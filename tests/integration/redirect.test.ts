import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

describe("GET /:slug and HEAD /:slug", () => {
  let db: LinkDatabase;
  let app: FastifyInstance;

  beforeEach(() => {
    db = new LinkDatabase(":memory:");
    app = createApp({
      db,
      config: {
        port: 3000,
        host: "127.0.0.1",
        dbPath: ":memory:",
        baseUrl: "http://localhost:3000",
      },
      now: () => new Date("2026-12-21T12:00:00.000Z"),
    });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it("redirects GET /:slug with 302, no-store, and counts clicks including bots", async () => {
    db.insertLink("AbC123", "https://example.com/target", "2026-12-21T00:00:00.000Z");

    const first = await app.inject({ method: "GET", url: "/AbC123" });
    expect(first.statusCode).toBe(302);
    expect(first.headers.location).toBe("https://example.com/target");
    expect(first.headers["cache-control"]).toBe("no-store");

    const botVisit = await app.inject({
      method: "GET",
      url: "/AbC123",
      headers: { "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    });
    expect(botVisit.statusCode).toBe(302);

    expect(db.getTotalClicks("AbC123")).toBe(2);
  });

  it("redirects HEAD /:slug with 302 and no-store without counting a click", async () => {
    db.insertLink("AbC123", "https://example.com/target", "2026-12-21T00:00:00.000Z");

    const headRes = await app.inject({ method: "HEAD", url: "/AbC123" });
    expect(headRes.statusCode).toBe(302);
    expect(headRes.headers.location).toBe("https://example.com/target");
    expect(headRes.headers["cache-control"]).toBe("no-store");
    expect(headRes.body).toBe("");
    expect(db.getTotalClicks("AbC123")).toBe(0);
  });

  it("enforces case-sensitive slug lookup and returns 404 NOT_FOUND for unknown or malformed slugs", async () => {
    db.insertLink("AbC123", "https://example.com/target", "2026-12-21T00:00:00.000Z");

    for (const badPath of ["/abc123", "/NoSuch", "/bad_slug", "/ab12"]) {
      const getRes = await app.inject({ method: "GET", url: badPath });
      expect(getRes.statusCode).toBe(404);
      expect(getRes.json()).toEqual({
        code: "NOT_FOUND",
        message: expect.any(String),
      });

      const headRes = await app.inject({ method: "HEAD", url: badPath });
      expect(headRes.statusCode).toBe(404);
    }
  });

  it("redirects a chosen slug, counting GET only and only for that link", async () => {
    const url = "https://example.com/spring";
    db.insertLink("spring-sale", url, "2026-12-21T00:00:00.000Z", true);
    db.insertLink("aB3xY9", url, "2026-12-21T00:00:00.000Z");

    const head = await app.inject({ method: "HEAD", url: "/spring-sale" });
    const get = await app.inject({ method: "GET", url: "/spring-sale" });

    expect(head.statusCode).toBe(302);
    expect(get.statusCode).toBe(302);
    expect(get.headers.location).toBe(url);
    expect(db.getTotalClicks("spring-sale")).toBe(1);
    expect(db.getTotalClicks("aB3xY9")).toBe(0);
  });
});

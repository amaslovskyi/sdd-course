import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

const EXPIRY = "2026-12-31T18:00:00.000Z";
const TARGET = "https://example.com/target";
const GONE = { code: "GONE", message: "Short link has expired." };

describe("GET and HEAD /:slug expiry", () => {
  let db: LinkDatabase;
  let app: FastifyInstance;
  let nowIso: string;

  beforeEach(() => {
    nowIso = "2026-12-31T17:59:59.999Z";
    db = new LinkDatabase(":memory:");
    app = createApp({
      db,
      config: {
        port: 3000,
        host: "127.0.0.1",
        dbPath: ":memory:",
        baseUrl: "http://localhost:3000",
      },
      now: () => new Date(nowIso),
    });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it("redirects a future-expiry slug with 302 and counts a GET click", async () => {
    db.insertLink("AbC123", TARGET, "2026-12-21T00:00:00.000Z", false, EXPIRY);

    const res = await app.inject({ method: "GET", url: "/AbC123" });

    // Break: treating a not-yet-expired link as gone, or skipping the click.
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(TARGET);
    expect(db.getTotalClicks("AbC123")).toBe(1);
  });

  it("returns 410 GONE for GET at the expiry instant and does not count a click", async () => {
    db.insertLink("AbC123", TARGET, "2026-12-21T00:00:00.000Z", false, EXPIRY);
    nowIso = EXPIRY;

    const res = await app.inject({ method: "GET", url: "/AbC123" });

    // Break: redirecting at expiry, returning 404, or recording a click on a gone link.
    expect(res.statusCode).toBe(410);
    expect(res.json()).toEqual(GONE);
    expect(db.getTotalClicks("AbC123")).toBe(0);
    expect(db.findBySlug("AbC123")?.originalUrl).toBe(TARGET);
  });

  it("returns 410 for GET of an expired chosen slug", async () => {
    db.insertLink("spring-sale", "https://example.com/spring", "2026-12-21T00:00:00.000Z", true, EXPIRY);
    nowIso = "2026-12-31T18:00:00.001Z";

    const res = await app.inject({ method: "GET", url: "/spring-sale" });

    expect(res.statusCode).toBe(410);
    expect(res.json()).toEqual(GONE);
  });

  it("returns 410 with an empty body for HEAD of an expired slug and records no click", async () => {
    db.insertLink("AbC123", TARGET, "2026-12-21T00:00:00.000Z", false, EXPIRY);
    nowIso = EXPIRY;

    const res = await app.inject({ method: "HEAD", url: "/AbC123" });

    expect(res.statusCode).toBe(410);
    expect(res.body).toBe("");
    // A JSON Content-Length with an empty HEAD body makes clients hang waiting for bytes.
    expect(res.headers["content-length"] ?? "0").toBe("0");
    expect(db.getTotalClicks("AbC123")).toBe(0);
  });

  it("keeps unknown slugs as 404", async () => {
    nowIso = EXPIRY;

    const res = await app.inject({ method: "GET", url: "/NoSuch" });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      code: "NOT_FOUND",
      message: "Short link not found.",
    });
  });
});

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

describe("Static Web UI routes", () => {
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
    });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it("GET / serves public/index.html as 200 text/html", async () => {
    const res = await app.inject({ method: "GET", url: "/" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.body).toContain("<form");
    expect(res.body).toContain("/api/links");
  });

  it("unmatched routes return 404 NOT_FOUND JSON", async () => {
    const res = await app.inject({ method: "GET", url: "/unknown/nested/path" });
    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.json()).toEqual({
      code: "NOT_FOUND",
      message: expect.any(String),
    });
  });

  it("GET /stats/:slug serves HTML for existing slug and JSON errors for invalid or unknown slugs", async () => {
    db.insertLink("aB3xY9", "https://example.com/stats-ui", "2026-12-21T00:00:00.000Z");

    const okRes = await app.inject({ method: "GET", url: "/stats/aB3xY9" });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.headers["content-type"]).toContain("text/html");
    expect(okRes.body).toContain("stats-view");

    const invalidRes = await app.inject({ method: "GET", url: "/stats/ab" });
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.json().code).toBe("INVALID_SLUG");

    const missingRes = await app.inject({ method: "GET", url: "/stats/NoSuch" });
    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.json().code).toBe("NOT_FOUND");
  });

  it("offers an optional slug field and recognizes dashed slugs on the stats page", async () => {
    const res = await app.inject({ method: "GET", url: "/" });
    expect(res.body).toContain('id="slug-input"');
    expect(res.body).toContain("slug: slugInput.value");
    expect(res.body).toContain("[a-zA-Z0-9][a-zA-Z0-9-]{1,28}[a-zA-Z0-9]");
  });

  it("offers an optional UTC expiry field and expired badge markup", async () => {
    const res = await app.inject({ method: "GET", url: "/" });

    // Break: a form that cannot send expiresAt, or a stats page with no expired badge.
    expect(res.body).toContain('id="expires-at-input"');
    expect(res.body).toContain("UTC");
    expect(res.body).toContain("expiresAt");
    expect(res.body).toContain('id="stats-expired-badge"');
    expect(res.body).toContain("data.expired");
  });
});

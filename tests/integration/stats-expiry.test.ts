import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

const EXPIRY = "2026-12-31T18:00:00.000Z";
const CREATED = "2026-12-21T00:00:00.000Z";

describe("stats expiry fields", () => {
  let db: LinkDatabase;
  let app: FastifyInstance;
  let nowIso: string;

  beforeEach(() => {
    nowIso = "2026-12-21T15:30:00.000Z";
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

  it("includes expiresAt null and expired false for a permanent link", async () => {
    db.insertLink("AbC123", "https://example.com/permanent", CREATED);

    const res = await app.inject({ method: "GET", url: "/api/links/AbC123/stats" });

    // Break: omitting expiry fields from the stats JSON contract.
    expect(res.statusCode).toBe(200);
    expect(res.json().expiresAt).toBeNull();
    expect(res.json().expired).toBe(false);
  });

  it("reports expired true at the expiry instant and still returns click counts", async () => {
    db.insertLink("AbC123", "https://example.com/gone", CREATED, false, EXPIRY);
    db.incrementDailyClick("AbC123", "2026-12-21");
    db.incrementDailyClick("AbC123", "2026-12-21");
    nowIso = EXPIRY;

    const res = await app.inject({ method: "GET", url: "/api/links/AbC123/stats" });

    expect(res.statusCode).toBe(200);
    expect(res.json().originalUrl).toBe("https://example.com/gone");
    expect(res.json().totalClicks).toBe(2);
    expect(res.json().expiresAt).toBe(EXPIRY);
    expect(res.json().expired).toBe(true);
  });

  it("reports expired false one millisecond before the expiry instant", async () => {
    db.insertLink("AbC123", "https://example.com/live", CREATED, false, EXPIRY);
    nowIso = "2026-12-31T17:59:59.999Z";

    const res = await app.inject({ method: "GET", url: "/api/links/AbC123/stats" });

    expect(res.statusCode).toBe(200);
    expect(res.json().expiresAt).toBe(EXPIRY);
    expect(res.json().expired).toBe(false);
  });

  it("serves HTML stats for an expired slug without counting a click", async () => {
    db.insertLink("AbC123", "https://example.com/gone", CREATED, false, EXPIRY);
    db.incrementDailyClick("AbC123", "2026-12-21");
    db.incrementDailyClick("AbC123", "2026-12-21");
    db.incrementDailyClick("AbC123", "2026-12-21");
    db.incrementDailyClick("AbC123", "2026-12-21");
    nowIso = EXPIRY;

    const page = await app.inject({ method: "GET", url: "/stats/AbC123" });
    const json = await app.inject({ method: "GET", url: "/api/links/AbC123/stats" });

    expect(page.statusCode).toBe(200);
    expect(page.headers["content-type"]).toContain("text/html");
    expect(json.statusCode).toBe(200);
    expect(db.getTotalClicks("AbC123")).toBe(4);
  });

  it("still loads the shorten page and a live stats page", async () => {
    db.insertLink("AbC123", "https://example.com/live", CREATED);

    const home = await app.inject({ method: "GET", url: "/" });
    const stats = await app.inject({ method: "GET", url: "/stats/AbC123" });

    expect(home.statusCode).toBe(200);
    expect(home.body).toContain("<form");
    expect(stats.statusCode).toBe(200);
    expect(stats.body).toContain("stats-view");
  });
});

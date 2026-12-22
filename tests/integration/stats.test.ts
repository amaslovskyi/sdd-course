import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

describe("GET /api/links/:slug/stats", () => {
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
      now: () => new Date("2026-12-21T15:30:00.000Z"),
    });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it("returns totalClicks=0 and 7 zero-filled chronological UTC days for a new link", async () => {
    db.insertLink("aB3xY9", "https://example.com/zero", "2026-12-21T00:00:00.000Z");

    const res = await app.inject({ method: "GET", url: "/api/links/aB3xY9/stats" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      slug: "aB3xY9",
      originalUrl: "https://example.com/zero",
      shortUrl: "http://localhost:3000/aB3xY9",
      statsUrl: "http://localhost:3000/stats/aB3xY9",
      createdAt: "2026-12-21T00:00:00.000Z",
      expiresAt: null,
      expired: false,
      totalClicks: 0,
      last7Days: [
        { date: "2026-12-15", clicks: 0 },
        { date: "2026-12-16", clicks: 0 },
        { date: "2026-12-17", clicks: 0 },
        { date: "2026-12-18", clicks: 0 },
        { date: "2026-12-19", clicks: 0 },
        { date: "2026-12-20", clicks: 0 },
        { date: "2026-12-21", clicks: 0 },
      ],
    });
  });

  it("includes older clicks in totalClicks while last7Days shows only the last 7 UTC days", async () => {
    db.insertLink("aB3xY9", "https://example.com/active", "2026-12-01T00:00:00.000Z");
    db.incrementDailyClick("aB3xY9", "2026-12-05");
    db.incrementDailyClick("aB3xY9", "2026-12-14"); // 8 days ago (outside 7-day window)
    db.incrementDailyClick("aB3xY9", "2026-12-16");
    db.incrementDailyClick("aB3xY9", "2026-12-16");
    db.incrementDailyClick("aB3xY9", "2026-12-21");

    const res = await app.inject({ method: "GET", url: "/api/links/aB3xY9/stats" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.totalClicks).toBe(5);
    expect(body.last7Days).toEqual([
      { date: "2026-12-15", clicks: 0 },
      { date: "2026-12-16", clicks: 2 },
      { date: "2026-12-17", clicks: 0 },
      { date: "2026-12-18", clicks: 0 },
      { date: "2026-12-19", clicks: 0 },
      { date: "2026-12-20", clicks: 0 },
      { date: "2026-12-21", clicks: 1 },
    ]);
  });

  it("returns 400 INVALID_SLUG for malformed slugs and 404 NOT_FOUND for unknown or case-mismatched slugs", async () => {
    db.insertLink("AbC123", "https://example.com/case", "2026-12-21T00:00:00.000Z");

    const badSlug = await app.inject({ method: "GET", url: "/api/links/bad_1/stats" });
    expect(badSlug.statusCode).toBe(400);
    expect(badSlug.json().code).toBe("INVALID_SLUG");

    const wrongCase = await app.inject({ method: "GET", url: "/api/links/abc123/stats" });
    expect(wrongCase.statusCode).toBe(404);
    expect(wrongCase.json().code).toBe("NOT_FOUND");

    const unknown = await app.inject({ method: "GET", url: "/api/links/NoSuch/stats" });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().code).toBe("NOT_FOUND");
  });

  it("serves JSON and HTML stats for a chosen slug", async () => {
    db.insertLink("spring-sale", "https://example.com/s", "2026-12-21T00:00:00.000Z", true);

    const json = await app.inject({ method: "GET", url: "/api/links/spring-sale/stats" });
    const page = await app.inject({ method: "GET", url: "/stats/spring-sale" });

    expect(json.statusCode).toBe(200);
    expect(json.json()).toMatchObject({ slug: "spring-sale", totalClicks: 0 });
    expect(page.statusCode).toBe(200);
  });
});

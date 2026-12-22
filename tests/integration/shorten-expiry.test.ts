import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

const NOW = "2026-12-22T12:00:00.000Z";
const FUTURE = "2026-12-31T18:00:00.000Z";

describe("POST /api/links expiresAt parsing", () => {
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
      now: () => new Date(NOW),
    });
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  const post = (payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/links", payload });

  it.each([
    ["omitted", {}],
    ["null", { expiresAt: null }],
    ["empty", { expiresAt: "" }],
    ["whitespace", { expiresAt: "   " }],
  ])("treats %s expiresAt as no expiry", async (_name, extra) => {
    const res = await post({ url: "https://example.com/permanent", ...extra });

    // Break: rejecting a blank expiry, or storing a date when none was requested.
    expect(res.statusCode).toBe(201);
    expect(res.json().expiresAt).toBeNull();
    expect(db.findBySlug(res.json().slug)?.expiresAt).toBeNull();
  });

  it("accepts a future UTC instant ending in Z and returns the stored expiry", async () => {
    const res = await post({ url: "https://example.com/expiring", expiresAt: FUTURE });

    // Break: dropping a valid future expiresAt, or returning a non-canonical instant.
    expect(res.statusCode).toBe(201);
    expect(res.json().expiresAt).toBe(FUTURE);
    expect(db.findBySlug(res.json().slug)?.expiresAt).toBe(FUTURE);
  });

  it("canonicalizes a future Z instant without milliseconds", async () => {
    const res = await post({
      url: "https://example.com/no-ms",
      expiresAt: "2026-12-31T18:00:00Z",
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().expiresAt).toBe(FUTURE);
  });

  it.each([
    ["past", "2026-12-22T11:59:59.000Z"],
    ["equal to now", NOW],
    ["offset instead of Z", "2026-12-31T18:00:00+02:00"],
    ["date only", "2026-12-31"],
    ["unparseable", "tomorrow"],
  ])("rejects a %s expiresAt with 400 INVALID_EXPIRY and stores nothing", async (_name, expiresAt) => {
    const url = `https://example.com/${encodeURIComponent(String(expiresAt))}`;
    const res = await post({ url, expiresAt });

    // Break: accepting an expiry that is not a future UTC Z instant.
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("INVALID_EXPIRY");
    expect(typeof res.json().message).toBe("string");
    expect(db.findGeneratedByUrl(url)).toBeNull();
  });

  it("rejects a non-string expiresAt with 400 INVALID_EXPIRY", async () => {
    const res = await post({ url: "https://example.com/number", expiresAt: 42 });

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("INVALID_EXPIRY");
    expect(db.findGeneratedByUrl("https://example.com/number")).toBeNull();
  });

  it("reports an invalid URL before an invalid expiry", async () => {
    const res = await post({ url: "ftp://example.com/file", expiresAt: "tomorrow" });

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("INVALID_URL");
  });
});

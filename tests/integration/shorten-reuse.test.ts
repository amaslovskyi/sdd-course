import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

const NOW = "2026-12-22T12:00:00.000Z";
const FUTURE = "2026-12-31T18:00:00.000Z";
const OTHER_FUTURE = "2026-12-30T18:00:00.000Z";
const DOCS = "https://example.com/docs";
const SPRING = "https://example.com/spring";

describe("POST /api/links create reuse with expiry", () => {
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

  it("always creates a new generated link when the request includes expiry", async () => {
    const permanent = await post({ url: DOCS });
    expect(permanent.statusCode).toBe(201);

    const expiring = await post({ url: DOCS, expiresAt: FUTURE });

    // Break: reusing the permanent generated slug and dropping the requested expiry.
    expect(expiring.statusCode).toBe(201);
    expect(expiring.json().slug).not.toBe(permanent.json().slug);
    expect(expiring.json().expiresAt).toBe(FUTURE);
    expect(db.findBySlug(permanent.json().slug)?.expiresAt).toBeNull();
  });

  it("allows a second expiring generated link for the same URL", async () => {
    const first = await post({ url: DOCS, expiresAt: FUTURE });
    const second = await post({ url: DOCS, expiresAt: OTHER_FUTURE });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(second.json().slug).not.toBe(first.json().slug);
    expect(second.json().expiresAt).toBe(OTHER_FUTURE);
  });

  it("reuses only a never-expiring generated link when no date is requested", async () => {
    const first = await post({ url: DOCS });
    const second = await post({ url: DOCS });

    expect(second.statusCode).toBe(200);
    expect(second.json().slug).toBe(first.json().slug);
    expect(second.json().expiresAt).toBeNull();
  });

  it("does not reuse a live expiring generated link when no date is requested", async () => {
    const expiring = await post({ url: DOCS, expiresAt: FUTURE });
    const permanent = await post({ url: DOCS });

    // Break: returning the live expiring slug for a request that asked for no expiry.
    expect(permanent.statusCode).toBe(201);
    expect(permanent.json().slug).not.toBe(expiring.json().slug);
    expect(permanent.json().expiresAt).toBeNull();
  });

  it("creates a new permanent generated slug after the only generated link has expired", async () => {
    db.insertLink("AbC123", DOCS, "2026-12-21T00:00:00.000Z", false, "2026-12-22T11:00:00.000Z");

    const res = await post({ url: DOCS });

    expect(res.statusCode).toBe(201);
    expect(res.json().slug).not.toBe("AbC123");
    expect(res.json().expiresAt).toBeNull();
    expect(db.findBySlug("AbC123")).not.toBeNull();
  });

  it("returns the existing chosen slug when the requested expiry matches", async () => {
    const first = await post({ url: SPRING, slug: "spring-sale" });
    const samePermanent = await post({ url: SPRING, slug: "spring-sale" });
    expect(samePermanent.statusCode).toBe(200);
    expect(samePermanent.json().slug).toBe("spring-sale");
    expect(samePermanent.json().expiresAt).toBeNull();

    const expiring = await post({ url: SPRING, slug: "spring-exp", expiresAt: FUTURE });
    const sameExpiry = await post({ url: SPRING, slug: "spring-exp", expiresAt: FUTURE });
    expect(expiring.statusCode).toBe(201);
    expect(sameExpiry.statusCode).toBe(200);
    expect(sameExpiry.json().expiresAt).toBe(FUTURE);
    expect(first.json().slug).toBe("spring-sale");
  });

  it("returns 409 when a chosen slug exists with a different expiry and leaves the date unchanged", async () => {
    await post({ url: SPRING, slug: "spring-sale" });

    const res = await post({ url: SPRING, slug: "spring-sale", expiresAt: FUTURE });

    // Break: overwriting a stored expiry, or treating a date mismatch as a successful reuse.
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ code: "SLUG_TAKEN", message: "This slug is already taken." });
    expect(db.findBySlug("spring-sale")?.expiresAt).toBeNull();
  });

  it("returns 409 when a no-date request meets an expiring chosen slug", async () => {
    await post({ url: SPRING, slug: "spring-sale", expiresAt: FUTURE });

    const res = await post({ url: SPRING, slug: "spring-sale" });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ code: "SLUG_TAKEN", message: "This slug is already taken." });
    expect(db.findBySlug("spring-sale")?.expiresAt).toBe(FUTURE);
  });

  it("keeps an expired chosen slug reserved", async () => {
    db.insertLink(
      "spring-sale",
      SPRING,
      "2026-12-21T00:00:00.000Z",
      true,
      "2026-12-22T11:00:00.000Z",
    );

    const res = await post({ url: "https://example.com/other", slug: "spring-sale" });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ code: "SLUG_TAKEN", message: "This slug is already taken." });
  });
});

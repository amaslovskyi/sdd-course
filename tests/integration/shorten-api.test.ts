import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

describe("POST /api/links", () => {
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

  it("creates a new short link with 201 and derives URLs from BASE_URL only", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/links",
      headers: {
        "content-type": "application/json",
        host: "evil.example.com",
      },
      payload: { url: "https://example.com/docs?page=1" },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.slug).toMatch(/^[a-zA-Z0-9]{6}$/);
    expect(body.originalUrl).toBe("https://example.com/docs?page=1");
    expect(body.shortUrl).toBe(`http://localhost:3000/${body.slug}`);
    expect(body.statsUrl).toBe(`http://localhost:3000/stats/${body.slug}`);
    expect(typeof body.createdAt).toBe("string");
  });

  it("returns 200 and the existing short link for duplicate normalized URLs", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/api/links",
      payload: { url: "https://Example.COM" },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: "/api/links",
      payload: { url: "  https://example.com/  " },
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().slug).toBe(first.json().slug);
  });

  it("handles concurrent duplicate submissions without error", async () => {
    const [a, b] = await Promise.all([
      app.inject({ method: "POST", url: "/api/links", payload: { url: "https://example.com/race" } }),
      app.inject({ method: "POST", url: "/api/links", payload: { url: "https://example.com/race" } }),
    ]);

    expect([200, 201]).toContain(a.statusCode);
    expect([200, 201]).toContain(b.statusCode);
    expect(a.json().slug).toBe(b.json().slug);
  });

  it("returns 400 INVALID_JSON for non-JSON, empty, malformed, or array bodies", async () => {
    const nonJson = await app.inject({
      method: "POST",
      url: "/api/links",
      headers: { "content-type": "text/plain" },
      payload: "https://example.com",
    });
    expect(nonJson.statusCode).toBe(400);
    expect(nonJson.json().code).toBe("INVALID_JSON");

    const empty = await app.inject({
      method: "POST",
      url: "/api/links",
      headers: { "content-type": "application/json" },
      payload: "",
    });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().code).toBe("INVALID_JSON");

    const arrayBody = await app.inject({
      method: "POST",
      url: "/api/links",
      payload: ["https://example.com"],
    });
    expect(arrayBody.statusCode).toBe(400);
    expect(arrayBody.json().code).toBe("INVALID_JSON");
  });

  it("returns 400 INVALID_URL when url is missing or invalid", async () => {
    const missing = await app.inject({
      method: "POST",
      url: "/api/links",
      payload: {},
    });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().code).toBe("INVALID_URL");

    const badScheme = await app.inject({
      method: "POST",
      url: "/api/links",
      payload: { url: "ftp://example.com/file" },
    });
    expect(badScheme.statusCode).toBe(400);
    expect(badScheme.json().code).toBe("INVALID_URL");
  });

  it("returns 400 SELF_REFERENTIAL_URL against BASE_URL even if Host header differs", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/links",
      headers: { host: "other.example.com" },
      payload: { url: "http://localhost:3000/abc123" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("SELF_REFERENTIAL_URL");
  });

  it("returns 413 PAYLOAD_TOO_LARGE when request body exceeds 16 KB", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/links",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ url: `https://example.com/${"x".repeat(17000)}` }),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json().code).toBe("PAYLOAD_TOO_LARGE");
  });

  describe("with a chosen slug", () => {
    const post = (url: string, slug?: unknown) =>
      app.inject({ method: "POST", url: "/api/links", payload: { url, slug } });

    it("creates the link with exactly that slug", async () => {
      const res = await post("https://example.com/spring", "  Spring-Sale ");
      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({
        slug: "Spring-Sale",
        shortUrl: "http://localhost:3000/Spring-Sale",
        statsUrl: "http://localhost:3000/stats/Spring-Sale",
      });
    });

    it("returns the existing link for the same URL and slug", async () => {
      const first = await post("https://example.com/a", "spring-sale");
      const second = await post("https://example.com/a", "spring-sale");
      expect(second.statusCode).toBe(200);
      expect(second.json()).toEqual(first.json());
    });

    it("returns 409 SLUG_TAKEN for another URL and leaves the link unchanged", async () => {
      await post("https://example.com/a", "spring-sale");
      const res = await post("https://example.com/b", "spring-sale");
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({ code: "SLUG_TAKEN", message: "This slug is already taken." });
      expect(db.findBySlug("spring-sale")?.originalUrl).toBe("https://example.com/a");
    });

    it("returns 400 INVALID_SLUG and stores nothing", async () => {
      const res = await post("https://example.com/c", "-bad");
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe("INVALID_SLUG");
      expect(db.findGeneratedByUrl("https://example.com/c")).toBeNull();
      expect(db.findBySlug("-bad")).toBeNull();
    });

    it("adds a second link to an already shortened URL", async () => {
      const generated = (await post("https://example.com/a")).json().slug;
      const res = await post("https://example.com/a", "summer");
      expect(res.statusCode).toBe(201);
      expect(res.json().slug).toBe("summer");
      expect(db.findBySlug(generated)).not.toBeNull();
    });

    it("lets exactly one of two requests for a slug succeed", async () => {
      const results = await Promise.all([
        post("https://example.com/a", "race"),
        post("https://example.com/b", "race"),
      ]);
      expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    });

    it.each([
      ["https://example.com/a", 200],
      ["https://example.com/b", 409],
    ])("handles a slug taken between lookup and insert (%s)", async (url, status) => {
      db.insertLink("late", "https://example.com/a", "2026-12-22T00:00:00.000Z", true);
      // The first lookup misses, as if another process inserted right after it.
      vi.spyOn(db, "findBySlug").mockReturnValueOnce(null);

      const res = await post(url, "late");

      expect(res.statusCode).toBe(status);
    });
  });

  describe("without a chosen slug", () => {
    const post = (payload: Record<string, unknown>) =>
      app.inject({ method: "POST", url: "/api/links", payload });

    it.each([{}, { slug: "" }, { slug: "   " }, { slug: null }])(
      "generates six characters for %o",
      async (extra) => {
        const res = await post({ url: "https://example.com/plain", ...extra });
        expect(res.statusCode).toBe(201);
        expect(res.json().slug).toMatch(/^[a-zA-Z0-9]{6}$/);
      },
    );

    it("returns the generated link when the URL also has a chosen one", async () => {
      const url = "https://example.com/both";
      const generated = (await post({ url })).json().slug;
      await post({ url, slug: "chosen" });

      const res = await post({ url });

      expect(res.statusCode).toBe(200);
      expect(res.json().slug).toBe(generated);
    });

    it("creates a generated link when the URL has only chosen ones", async () => {
      const url = "https://example.com/only-chosen";
      await post({ url, slug: "chosen" });

      const res = await post({ url });

      expect(res.statusCode).toBe(201);
      expect(res.json().slug).toMatch(/^[a-zA-Z0-9]{6}$/);
    });
  });

  describe("refusal messages", () => {
    const format = {
      code: "INVALID_SLUG",
      message: "Slug must be 3 to 30 letters, digits or dashes, and must not start or end with a dash.",
    };

    it.each([
      ["reserved", "Admin", { code: "INVALID_SLUG", message: "This slug is not available." }],
      ["badly formed", "a_b", format],
      ["a number", 42, format],
      ["an array", ["abc"], format],
      ["an object", { a: 1 }, format],
    ])("explains a slug that is %s", async (_name, slug, body) => {
      const res = await app.inject({
        method: "POST",
        url: "/api/links",
        payload: { url: "https://example.com/r", slug },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual(body);
    });

    it("reports the URL error when both the URL and slug are bad", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/links",
        payload: { url: "ftp://example.com", slug: "-bad" },
      });
      expect(res.json().code).toBe("INVALID_URL");
    });
  });
});

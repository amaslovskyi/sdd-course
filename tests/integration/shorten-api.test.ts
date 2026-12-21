import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
});

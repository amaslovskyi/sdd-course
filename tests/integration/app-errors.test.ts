import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.ts";
import { LinkDatabase } from "../../src/db.ts";

describe("createApp global error and not-found handling", () => {
  let db: LinkDatabase;

  afterEach(() => {
    db?.close();
  });

  function buildTestApp() {
    db = new LinkDatabase(":memory:");
    return createApp({
      db,
      config: {
        port: 3000,
        host: "127.0.0.1",
        dbPath: ":memory:",
        baseUrl: "http://localhost:3000",
      },
    });
  }

  it("returns 404 NOT_FOUND JSON for unmatched routes", async () => {
    const app = buildTestApp();
    const res = await app.inject({ method: "GET", url: "/does/not/exist" });

    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.json()).toEqual({
      code: "NOT_FOUND",
      message: expect.any(String),
    });
    await app.close();
  });

  it("returns 400 INVALID_JSON for malformed JSON payloads", async () => {
    const app = buildTestApp();
    app.post("/test-json", async () => ({ ok: true }));

    const res = await app.inject({
      method: "POST",
      url: "/test-json",
      headers: { "content-type": "application/json" },
      payload: "{bad-json",
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "INVALID_JSON",
      message: expect.any(String),
    });
    await app.close();
  });

  it("returns 413 PAYLOAD_TOO_LARGE JSON when body exceeds 16 KB (16,384 bytes)", async () => {
    const app = buildTestApp();
    app.post("/test-limit", async () => ({ ok: true }));

    const oversized = JSON.stringify({ url: `https://example.com/${"a".repeat(17000)}` });
    const res = await app.inject({
      method: "POST",
      url: "/test-limit",
      headers: { "content-type": "application/json" },
      payload: oversized,
    });

    expect(res.statusCode).toBe(413);
    expect(res.json()).toEqual({
      code: "PAYLOAD_TOO_LARGE",
      message: expect.any(String),
    });
    await app.close();
  });

  it("maps unexpected errors to 500 INTERNAL_ERROR without leaking stack traces", async () => {
    const app = buildTestApp();
    app.get("/boom", async () => {
      throw new Error("SQLITE_SECRET_PATH /tmp/secret.db");
    });

    const res = await app.inject({ method: "GET", url: "/boom" });

    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body).toEqual({
      code: "INTERNAL_ERROR",
      message: "Internal server error.",
    });
    expect(JSON.stringify(body)).not.toContain("SQLITE_SECRET_PATH");
    await app.close();
  });
});

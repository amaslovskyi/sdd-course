import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.ts";

describe("loadConfig", () => {
  it("uses defaults when environment variables are omitted", () => {
    const config = loadConfig({});
    expect(config).toEqual({
      port: 3000,
      host: "127.0.0.1",
      dbPath: "./data/linklite.sqlite",
      baseUrl: "http://localhost:3000",
    });
  });

  it("derives default BASE_URL from custom PORT", () => {
    const config = loadConfig({ PORT: "8080" });
    expect(config.port).toBe(8080);
    expect(config.baseUrl).toBe("http://localhost:8080");
  });

  it("accepts custom BASE_URL and strips trailing slash", () => {
    const config = loadConfig({
      PORT: "4000",
      HOST: "0.0.0.0",
      DB_PATH: ":memory:",
      BASE_URL: "https://sho.rt/",
    });
    expect(config).toEqual({
      port: 4000,
      host: "0.0.0.0",
      dbPath: ":memory:",
      baseUrl: "https://sho.rt",
    });
  });

  it("rejects invalid PORT values", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow(/PORT/i);
    expect(() => loadConfig({ PORT: "0" })).toThrow(/PORT/i);
    expect(() => loadConfig({ PORT: "70000" })).toThrow(/PORT/i);
  });

  it("rejects invalid BASE_URL values", () => {
    expect(() => loadConfig({ BASE_URL: "not-a-url" })).toThrow(/BASE_URL/i);
    expect(() => loadConfig({ BASE_URL: "ftp://example.com" })).toThrow(/BASE_URL/i);
  });
});

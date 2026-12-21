import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startServer } from "../../src/index.ts";

describe("startServer entrypoint", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("creates SQLite parent directory, starts Fastify, serves requests, and shuts down cleanly", async () => {
    const baseDir = mkdtempSync(join(tmpdir(), "linklite-test-"));
    tempDirs.push(baseDir);
    const dbPath = join(baseDir, "nested", "linklite.sqlite");

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const handle = await startServer({
      PORT: "39871",
      HOST: "127.0.0.1",
      DB_PATH: dbPath,
    });

    try {
      expect(logSpy).toHaveBeenCalledWith("LinkLite is running at http://localhost:39871");
      expect(existsSync(dbPath)).toBe(true);

      const homeRes = await handle.app.inject({ method: "GET", url: "/" });
      expect(homeRes.statusCode).toBe(200);

      const createRes = await handle.app.inject({
        method: "POST",
        url: "/api/links",
        payload: { url: "https://example.com/smoke" },
      });
      expect(createRes.statusCode).toBe(201);
    } finally {
      logSpy.mockRestore();
      await handle.close();
    }
  });
});

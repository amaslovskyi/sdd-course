import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinkDatabase } from "../../src/db.ts";

const SCHEMA_001 = `
  CREATE TABLE links (
    slug TEXT PRIMARY KEY COLLATE BINARY,
    original_url TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE TABLE daily_clicks (
    slug TEXT NOT NULL COLLATE BINARY REFERENCES links(slug) ON DELETE CASCADE,
    day TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
    PRIMARY KEY (slug, day)
  );
  INSERT INTO links VALUES ('AbC123', 'https://example.com/upper', 't1');
  INSERT INTO links VALUES ('abc123', 'https://example.com/lower', 't2');
  INSERT INTO daily_clicks VALUES ('AbC123', '2026-12-20', 3);
  INSERT INTO daily_clicks VALUES ('AbC123', '2026-12-21', 2);
  INSERT INTO daily_clicks VALUES ('abc123', '2026-12-21', 7);
`;

describe("upgrading a 001 database", () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "linklite-upgrade-"));
    path = join(dir, "db.sqlite");
    const old = new DatabaseSync(path);
    old.exec(SCHEMA_001);
    old.close();
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function inspect<T>(read: (raw: DatabaseSync) => T): T {
    const raw = new DatabaseSync(path);
    try {
      return read(raw);
    } finally {
      raw.close();
    }
  }

  const dump = (raw: DatabaseSync) => ({
    version: raw.prepare("PRAGMA user_version").get()?.user_version,
    schema: raw.prepare("SELECT sql FROM sqlite_schema ORDER BY name").all(),
    links: raw.prepare("SELECT slug, original_url, created_at FROM links ORDER BY slug").all(),
    clicks: raw.prepare("SELECT slug, day, count FROM daily_clicks ORDER BY slug, day").all(),
  });

  it("keeps every link and click count and marks the schema as version 2", () => {
    const before = inspect(dump);

    new LinkDatabase(path).close();

    const after = inspect(dump);
    expect(after.version).toBe(2);
    expect(after.links).toEqual(before.links);
    expect(after.clicks).toEqual(before.clicks);
    expect(inspect((raw) => raw.prepare("SELECT SUM(is_custom) AS n FROM links").get()?.n)).toBe(0);
  });

  it("leaves foreign keys enforced and cascading", () => {
    const db = new LinkDatabase(path);
    expect(() => db.incrementDailyClick("nope00", "2026-12-22")).toThrow(/FOREIGN KEY/);
    db.close();

    inspect((raw) => raw.exec("DELETE FROM links WHERE slug = 'AbC123'"));
    expect(inspect(dump).clicks).toEqual([{ slug: "abc123", day: "2026-12-21", count: 7 }]);
  });

  it("changes nothing when reopened", () => {
    new LinkDatabase(path).close();
    const first = inspect(dump);
    new LinkDatabase(path).close();
    expect(inspect(dump)).toEqual(first);
  });

  it("fails and leaves the old database untouched when a click row is orphaned", () => {
    inspect((raw) => {
      raw.exec("PRAGMA foreign_keys = OFF");
      raw.exec("INSERT INTO daily_clicks VALUES ('ghost1', '2026-12-21', 1)");
    });
    const before = inspect(dump);

    expect(() => new LinkDatabase(path)).toThrow(/upgrade/i);
    expect(inspect(dump)).toEqual(before);
  });

  it("opens an up-to-date database while another connection is writing", () => {
    new LinkDatabase(path).close();
    const writer = new DatabaseSync(path);
    writer.exec("BEGIN IMMEDIATE");
    try {
      expect(() => new LinkDatabase(path).close()).not.toThrow();
    } finally {
      writer.exec("ROLLBACK");
      writer.close();
    }
  });
});

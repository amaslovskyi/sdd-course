import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinkDatabase } from "../../src/db.ts";

/** Version 2 schema: generated links are unique per URL and have no expiry column. */
const SCHEMA_V2 = `
  CREATE TABLE links (
    slug TEXT PRIMARY KEY COLLATE BINARY,
    original_url TEXT NOT NULL,
    created_at TEXT NOT NULL,
    is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1))
  );
  CREATE UNIQUE INDEX links_generated_url
    ON links(original_url) WHERE is_custom = 0;
  CREATE TABLE daily_clicks (
    slug TEXT NOT NULL COLLATE BINARY REFERENCES links(slug) ON DELETE CASCADE,
    day TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
    PRIMARY KEY (slug, day)
  );
  INSERT INTO links VALUES ('AbC123', 'https://example.com/docs', '2026-12-21T00:00:00.000Z', 0);
  INSERT INTO links VALUES ('spring-sale', 'https://example.com/spring', '2026-12-21T00:00:01.000Z', 1);
  INSERT INTO daily_clicks VALUES ('AbC123', '2026-12-20', 3);
  INSERT INTO daily_clicks VALUES ('AbC123', '2026-12-21', 2);
  PRAGMA user_version = 2;
`;

describe("schema version 3", () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "linklite-v3-"));
    path = join(dir, "db.sqlite");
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

  function indexNames(): string[] {
    return inspect((raw) =>
      (
        raw
          .prepare("SELECT name FROM sqlite_schema WHERE type = 'index' AND tbl_name = 'links'")
          .all() as Array<{ name: string }>
      ).map((row) => row.name),
    );
  }

  it("creates a nullable expires_at column on a fresh database", () => {
    new LinkDatabase(path).close();

    const columns = inspect((raw) => raw.prepare("PRAGMA table_info(links)").all()) as Array<{
      name: string;
      notnull: number;
    }>;
    const expiresAt = columns.find((column) => column.name === "expires_at");

    // Break: a v3 database that cannot store links that never expire.
    expect(inspect((raw) => raw.prepare("PRAGMA user_version").get()?.user_version)).toBe(3);
    expect(expiresAt).toBeDefined();
    expect(expiresAt?.notnull).toBe(0);

    inspect((raw) => {
      raw.exec(
        "INSERT INTO links (slug, original_url, created_at, is_custom, expires_at) VALUES ('perm01', 'https://example.com/p', 't', 0, NULL)",
      );
    });
    expect(
      inspect((raw) => raw.prepare("SELECT expires_at FROM links WHERE slug = 'perm01'").get()),
    ).toEqual({ expires_at: null });
  });

  it("upgrades a version 2 database without losing links or click counts", () => {
    inspect((raw) => raw.exec(SCHEMA_V2));
    const beforeLinks = inspect((raw) =>
      raw.prepare("SELECT slug, original_url, created_at, is_custom FROM links ORDER BY slug").all(),
    );
    const beforeClicks = inspect((raw) =>
      raw.prepare("SELECT slug, day, count FROM daily_clicks ORDER BY slug, day").all(),
    );

    new LinkDatabase(path).close();

    // Break: an upgrade that drops rows, click counts, or leaves expiry non-null.
    expect(inspect((raw) => raw.prepare("PRAGMA user_version").get()?.user_version)).toBe(3);
    expect(
      inspect((raw) =>
        raw.prepare("SELECT slug, original_url, created_at, is_custom FROM links ORDER BY slug").all(),
      ),
    ).toEqual(beforeLinks);
    expect(
      inspect((raw) =>
        raw.prepare("SELECT slug, day, count FROM daily_clicks ORDER BY slug, day").all(),
      ),
    ).toEqual(beforeClicks);
    expect(
      inspect((raw) => raw.prepare("SELECT expires_at FROM links WHERE slug = 'AbC123'").get()),
    ).toEqual({ expires_at: null });
  });

  it("drops links_generated_url and keeps one never-expiring generated row unique", () => {
    const db = new LinkDatabase(path);
    const url = "https://example.com/docs";
    db.insertLink("aB3xY9", url, "2026-12-21T00:00:00.000Z");

    // Break: the old generated-URL index remaining, or two permanent generated rows coexisting.
    expect(indexNames()).not.toContain("links_generated_url");
    expect(indexNames()).toContain("links_generated_permanent_url");
    expect(() => db.insertLink("Zz99Yy", url, "2026-12-21T00:00:01.000Z")).toThrow(/UNIQUE/);
    db.close();
  });

  it("lets an expiring generated row sit beside the never-expiring generated row", () => {
    const db = new LinkDatabase(path);
    const url = "https://example.com/docs";
    db.insertLink("aB3xY9", url, "2026-12-21T00:00:00.000Z");
    db.insertLink("exp001", url, "2026-12-21T00:00:01.000Z", false, "2026-12-31T18:00:00.000Z");

    // Break: treating an expiring generated insert as a duplicate of the permanent row.
    expect(db.findBySlug("aB3xY9")?.expiresAt).toBeNull();
    expect(db.findBySlug("exp001")?.expiresAt).toBe("2026-12-31T18:00:00.000Z");
    expect(db.findGeneratedByUrl(url)?.slug).toBe("aB3xY9");
    db.close();
  });
});

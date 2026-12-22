import { DatabaseSync } from "node:sqlite";

export interface LinkRecord {
  slug: string;
  originalUrl: string;
  createdAt: string;
}

export interface DailyClickRow {
  day: string;
  count: number;
}

const SCHEMA_VERSION = 2;

function createLinksTable(name: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${name} (
      slug TEXT PRIMARY KEY COLLATE BINARY,
      original_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1))
    );
  `;
}

/**
 * Thin SQLite wrapper using Node's built-in node:sqlite (DatabaseSync).
 * Enforces case-sensitive slugs (COLLATE BINARY) and one generated link per URL.
 */
export class LinkDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    try {
      // Enable WAL mode for concurrent reads/writes.
      this.db.exec("PRAGMA journal_mode = WAL;");
      // Foreign keys stay off during the upgrade: dropping the old links table
      // with them on would cascade and delete every click count.
      this.db.exec("PRAGMA foreign_keys = OFF;");
      this.initSchema();
      this.db.exec("PRAGMA foreign_keys = ON;");
    } catch (err) {
      this.db.close();
      throw err;
    }
  }

  /** Creates the schema, or upgrades an older one, in a single transaction. */
  private initSchema(): void {
    // An up-to-date database needs no write lock at startup.
    if (this.schemaVersion() >= SCHEMA_VERSION) {
      return;
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (this.needsUpgrade()) {
        this.upgradeLinksTable();
      }
      this.db.exec(`
        ${createLinksTable("links")}
        CREATE UNIQUE INDEX IF NOT EXISTS links_generated_url
          ON links(original_url) WHERE is_custom = 0;

        CREATE TABLE IF NOT EXISTS daily_clicks (
          slug TEXT NOT NULL COLLATE BINARY REFERENCES links(slug) ON DELETE CASCADE,
          day TEXT NOT NULL,
          count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
          PRIMARY KEY (slug, day)
        );

        PRAGMA user_version = ${SCHEMA_VERSION};
      `);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  private schemaVersion(): number {
    return Number(this.db.prepare("PRAGMA user_version").get()?.user_version);
  }

  private needsUpgrade(): boolean {
    const links = this.db
      .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'links'")
      .get();
    // Re-read inside the transaction: another process may have just upgraded.
    return this.schemaVersion() < SCHEMA_VERSION && links !== undefined;
  }

  /** Rebuilds links, because SQLite cannot drop a column's UNIQUE constraint. */
  private upgradeLinksTable(): void {
    this.db.exec(`
      ${createLinksTable("links_new")}
      INSERT INTO links_new (slug, original_url, created_at)
        SELECT slug, original_url, created_at FROM links;
      DROP TABLE links;
      ALTER TABLE links_new RENAME TO links;
    `);
    if (this.db.prepare("PRAGMA foreign_key_check").all().length > 0) {
      throw new Error("Database upgrade failed: click records point to missing links.");
    }
  }

  findBySlug(slug: string): LinkRecord | null {
    const stmt = this.db.prepare(
      "SELECT slug, original_url AS originalUrl, created_at AS createdAt FROM links WHERE slug = ?",
    );
    const row = stmt.get(slug) as LinkRecord | undefined;
    return row ?? null;
  }

  /** Finds the URL's generated link; chosen-slug links are never returned. */
  findGeneratedByUrl(originalUrl: string): LinkRecord | null {
    const stmt = this.db.prepare(
      "SELECT slug, original_url AS originalUrl, created_at AS createdAt FROM links WHERE original_url = ? AND is_custom = 0",
    );
    const row = stmt.get(originalUrl) as LinkRecord | undefined;
    return row ?? null;
  }

  insertLink(slug: string, originalUrl: string, createdAt: string, isCustom = false): void {
    const stmt = this.db.prepare(
      "INSERT INTO links (slug, original_url, created_at, is_custom) VALUES (?, ?, ?, ?)",
    );
    stmt.run(slug, originalUrl, createdAt, isCustom ? 1 : 0);
  }

  incrementDailyClick(slug: string, day: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO daily_clicks (slug, day, count)
      VALUES (?, ?, 1)
      ON CONFLICT(slug, day) DO UPDATE SET count = count + 1
    `);
    stmt.run(slug, day);
  }

  getTotalClicks(slug: string): number {
    const stmt = this.db.prepare(
      "SELECT COALESCE(SUM(count), 0) AS total FROM daily_clicks WHERE slug = ?",
    );
    const row = stmt.get(slug) as { total: number } | undefined;
    return row?.total ?? 0;
  }

  getDailyClicksInRange(slug: string, startDay: string, endDay: string): DailyClickRow[] {
    const stmt = this.db.prepare(`
      SELECT day, count
      FROM daily_clicks
      WHERE slug = ? AND day >= ? AND day <= ?
      ORDER BY day ASC
    `);
    return stmt.all(slug, startDay, endDay) as unknown as DailyClickRow[];
  }

  close(): void {
    this.db.close();
  }
}

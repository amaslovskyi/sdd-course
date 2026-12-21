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

/**
 * Thin SQLite wrapper using Node's built-in node:sqlite (DatabaseSync).
 * Enforces case-sensitive slugs (COLLATE BINARY) and UNIQUE original URLs.
 */
export class LinkDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    // Enable WAL mode for concurrent reads/writes and enforce foreign keys.
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS links (
        slug TEXT PRIMARY KEY COLLATE BINARY,
        original_url TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_clicks (
        slug TEXT NOT NULL COLLATE BINARY REFERENCES links(slug) ON DELETE CASCADE,
        day TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
        PRIMARY KEY (slug, day)
      );
    `);
  }

  findBySlug(slug: string): LinkRecord | null {
    const stmt = this.db.prepare(
      "SELECT slug, original_url AS originalUrl, created_at AS createdAt FROM links WHERE slug = ?",
    );
    const row = stmt.get(slug) as LinkRecord | undefined;
    return row ?? null;
  }

  findByOriginalUrl(originalUrl: string): LinkRecord | null {
    const stmt = this.db.prepare(
      "SELECT slug, original_url AS originalUrl, created_at AS createdAt FROM links WHERE original_url = ?",
    );
    const row = stmt.get(originalUrl) as LinkRecord | undefined;
    return row ?? null;
  }

  insertLink(slug: string, originalUrl: string, createdAt: string): void {
    const stmt = this.db.prepare(
      "INSERT INTO links (slug, original_url, created_at) VALUES (?, ?, ?)",
    );
    stmt.run(slug, originalUrl, createdAt);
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

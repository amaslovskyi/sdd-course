import { DatabaseSync } from "node:sqlite";

export interface LinkRecord {
  slug: string;
  originalUrl: string;
  createdAt: string;
  expiresAt: string | null;
}

export interface DailyClickRow {
  day: string;
  count: number;
}

const SCHEMA_VERSION = 3;

const LINK_COLUMNS =
  "slug, original_url AS originalUrl, created_at AS createdAt, expires_at AS expiresAt";

function createLinksTable(name: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${name} (
      slug TEXT PRIMARY KEY COLLATE BINARY,
      original_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1)),
      expires_at TEXT
    );
  `;
}

/**
 * Thin SQLite wrapper using Node's built-in node:sqlite (DatabaseSync).
 * Enforces case-sensitive slugs (COLLATE BINARY) and one never-expiring
 * generated link per URL.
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
      // Re-read inside the transaction: another process may have just upgraded.
      if (this.schemaVersion() >= SCHEMA_VERSION) {
        this.db.exec("COMMIT");
        return;
      }
      if (this.needsLegacyUpgrade()) {
        this.upgradeLinksTable();
      }
      this.db.exec(`
        ${createLinksTable("links")}
        CREATE TABLE IF NOT EXISTS daily_clicks (
          slug TEXT NOT NULL COLLATE BINARY REFERENCES links(slug) ON DELETE CASCADE,
          day TEXT NOT NULL,
          count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
          PRIMARY KEY (slug, day)
        );
      `);
      this.upgradeToVersion3();
      this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  private schemaVersion(): number {
    return Number(this.db.prepare("PRAGMA user_version").get()?.user_version);
  }

  /**
   * True for 001 databases that still use UNIQUE(original_url) and have no
   * is_custom column. Version 2 databases must skip this rebuild so chosen
   * slugs keep is_custom = 1.
   */
  private needsLegacyUpgrade(): boolean {
    const links = this.db
      .prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'links'")
      .get();
    if (links === undefined) {
      return false;
    }
    const columns = this.db.prepare("PRAGMA table_info(links)").all() as Array<{ name: string }>;
    return !columns.some((column) => column.name === "is_custom");
  }

  /** Rebuilds a 001 links table, because SQLite cannot drop a column's UNIQUE constraint. */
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

  /** Adds nullable expiry and replaces the generated-URL unique index. */
  private upgradeToVersion3(): void {
    const columns = this.db.prepare("PRAGMA table_info(links)").all() as Array<{ name: string }>;
    if (!columns.some((column) => column.name === "expires_at")) {
      this.db.exec("ALTER TABLE links ADD COLUMN expires_at TEXT");
    }
    // The old index allowed only one generated row per URL, including expiring ones.
    this.db.exec("DROP INDEX IF EXISTS links_generated_url");
    this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS links_generated_permanent_url
        ON links(original_url) WHERE is_custom = 0 AND expires_at IS NULL
    `);
  }

  findBySlug(slug: string): LinkRecord | null {
    const stmt = this.db.prepare(`SELECT ${LINK_COLUMNS} FROM links WHERE slug = ?`);
    const row = stmt.get(slug) as LinkRecord | undefined;
    return row ?? null;
  }

  /** Finds the URL's never-expiring generated link; chosen or expiring links are never returned. */
  findGeneratedByUrl(originalUrl: string): LinkRecord | null {
    const stmt = this.db.prepare(
      `SELECT ${LINK_COLUMNS} FROM links WHERE original_url = ? AND is_custom = 0 AND expires_at IS NULL`,
    );
    const row = stmt.get(originalUrl) as LinkRecord | undefined;
    return row ?? null;
  }

  insertLink(
    slug: string,
    originalUrl: string,
    createdAt: string,
    isCustom = false,
    expiresAt: string | null = null,
  ): void {
    const stmt = this.db.prepare(
      "INSERT INTO links (slug, original_url, created_at, is_custom, expires_at) VALUES (?, ?, ?, ?, ?)",
    );
    stmt.run(slug, originalUrl, createdAt, isCustom ? 1 : 0, expiresAt);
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

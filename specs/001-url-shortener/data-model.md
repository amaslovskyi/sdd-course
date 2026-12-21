# Data Model: LinkLite URL Shortener

**Feature Branch**: `001-url-shortener`  
**Date**: 2026-12-21  
**Spec**: [spec.md](./spec.md)

## Storage Engine

- **Engine**: SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`)
- **File**: Single SQLite file (`DB_PATH`, default `./data/linklite.sqlite`; `:memory:` in Vitest)
- **Pragmas**:
  - `PRAGMA journal_mode = WAL;` (concurrent read/write safety)
  - `PRAGMA foreign_keys = ON;` (referential integrity)

## Entities & Schema

### 1. `links` (Short Link)

Represents a shortened web address.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `slug` | `TEXT` | `PRIMARY KEY COLLATE BINARY` | Case-sensitive 6-character alphanumeric slug (`a-z`, `A-Z`, `0-9`) |
| `original_url` | `TEXT` | `NOT NULL UNIQUE` | Normalized `http://` or `https://` destination URL |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp (`YYYY-MM-DDTHH:mm:ss.sssZ`) |

- **Indexes**:
  - Primary key index on `slug` (`COLLATE BINARY` ensures case-sensitive lookups: `AbC123` != `abc123`).
  - Unique index on `original_url` for O(1) duplicate detection.

### 2. `daily_clicks` (Daily Clicks)

Represents the aggregated number of opens for a short link on one UTC calendar day.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `slug` | `TEXT` | `NOT NULL COLLATE BINARY REFERENCES links(slug) ON DELETE CASCADE` | Associated short link slug |
| `day` | `TEXT` | `NOT NULL` | UTC calendar date (`YYYY-MM-DD`) |
| `count` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (count >= 0)` | Number of opens recorded on `day` |

- **Primary Key**: Composite `PRIMARY KEY (slug, day)`.

## Validation & Normalization Rules

### Submitted URL (`original_url`)
- **Type**: Required non-empty string after trimming leading/trailing whitespace.
- **Max Length**: 2,048 characters (after trim).
- **Scheme**: Must be `http:` or `https:`.
- **Host**: Must parse cleanly via WHATWG `URL` with a non-empty `hostname`.
- **Self-Referential Check**: Host MUST NOT match LinkLite's configured `BASE_URL` host (defaults to `http://localhost:<PORT>`), compared case-insensitively. Incoming `Host` headers MUST NEVER be used for self-referential checks or short link generation.
- **Normalization**: `new URL(trimmed).href` — trims whitespace, lowercases scheme and host, normalizes default ports and default root trailing slash, and preserves path, query string, and fragment.

### Slug (`slug`)
- **Format**: Exact match `^[a-zA-Z0-9]{6}$`.
- **Case Sensitivity**: Case-sensitive (`COLLATE BINARY` in SQLite).
- **Generation**: Cryptographically random selection from 62 alphanumeric characters (`node:crypto` `randomInt`).

## Concurrency & State Transitions

1. **Shorten / Deduplicate (`links`)**:
   - Check for existing row by normalized `original_url`. If found, return existing row.
   - Otherwise generate a 6-character `slug` and `INSERT INTO links (slug, original_url, created_at) VALUES (?, ?, ?)`.
   - If `UNIQUE` constraint fails on `original_url` (concurrent duplicate submission), re-query by `original_url` and return the existing row idempotently.
   - If `PRIMARY KEY` constraint fails on `slug` (random collision), generate a new slug and retry (up to 10 attempts).
2. **Record Click (`daily_clicks`)**:
   - On valid `GET /:slug`, execute atomic upsert:
     ```sql
     INSERT INTO daily_clicks (slug, day, count)
     VALUES (?, ?, 1)
     ON CONFLICT(slug, day) DO UPDATE SET count = count + 1;
     ```
   - Counts every `GET /:slug` open, including automated bots. `HEAD /:slug` redirects without writing to `daily_clicks`.
3. **7-Day UTC Window & Total Clicks**:
   - `totalClicks`: `SELECT COALESCE(SUM(count), 0) AS total FROM daily_clicks WHERE slug = ?`.
   - `last7Days`: Build the 7 consecutive UTC dates `[today - 6 days, ..., today]` in `YYYY-MM-DD`, query `daily_clicks` for `day >= startDay AND day <= today`, and zero-fill any missing dates.

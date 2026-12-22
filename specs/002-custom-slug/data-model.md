# Data Model: Custom Slugs

Changes to the [001 data model](../001-url-shortener/data-model.md). `daily_clicks` is unchanged.

## `links`

| Column | Type | Constraints | Change |
|--------|------|-------------|--------|
| `slug` | `TEXT` | `PRIMARY KEY COLLATE BINARY` | May now be 3–30 characters with dashes |
| `original_url` | `TEXT` | `NOT NULL` | Column-level `UNIQUE` removed |
| `created_at` | `TEXT` | `NOT NULL` | None |
| `is_custom` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (is_custom IN (0,1))` | New |

```sql
CREATE UNIQUE INDEX IF NOT EXISTS links_generated_url ON links(original_url) WHERE is_custom = 0;
```

A URL has at most one generated link and any number of chosen ones. Schema version: `PRAGMA user_version = 2`. A new database is created directly in this shape; an old one is upgraded as in [research.md](./research.md) R1, with every existing row becoming `is_custom = 0`.

## Chosen slug validation (creation only)

1. Missing or `null`: generate.
2. Not a string: `INVALID_SLUG`.
3. Trim. Empty: generate.
4. Must match `^[a-zA-Z0-9][a-zA-Z0-9-]{1,28}[a-zA-Z0-9]$`, else `INVALID_SLUG`.
5. Lowercased value must not be `api`, `stats`, `admin`, `health`, `login`, `static` or `assets`, else `INVALID_SLUG`.

## Creating a link

**With a chosen slug**

| State of the slug | Result |
|-------------------|--------|
| Unused | Insert with `is_custom = 1`; `201` |
| Used for the same normalized URL (generated or chosen) | Return it unchanged; `200` |
| Used for a different URL | `409 SLUG_TAKEN` |

If the insert hits a constraint because of a concurrent request, read the slug again and apply the same table.

**Without a slug**: look up the URL among `is_custom = 0` rows only. Return it (`200`), or generate a six-character slug, skipping reserved words and taken slugs, and insert (`201`).

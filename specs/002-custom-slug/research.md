# Research: Custom Slugs

## R1. Upgrading existing databases

- **Decision**: At startup, if `links` exists and `PRAGMA user_version` is below 2, rebuild it: turn foreign keys **off**, `BEGIN IMMEDIATE`, create `links_new`, copy rows, drop `links`, rename, create the index, require an empty `PRAGMA foreign_key_check`, set `user_version = 2`, commit, turn foreign keys on. Roll back on any failure.
- **Rationale**: SQLite cannot drop a `UNIQUE` column constraint in place. `daily_clicks` references `links` with `ON DELETE CASCADE`.
- **Verified on Node 26.15.0 with a throwaway in-memory database**: with foreign keys on, the rebuild left **0 of 1** click rows and reported no violations. With foreign keys off, the row survived and the foreign key still pointed to `links`.
- **Details**: `PRAGMA foreign_keys` does nothing inside a transaction, so it must be set before `BEGIN`. `node:sqlite` enables foreign keys by default.
- **Alternatives**: A second table for chosen slugs (no rebuild, but slug uniqueness and click references would span two tables). A migration library (new dependency for one step).

## R2. Keeping one generated link per URL

- **Decision**: `is_custom` column plus `CREATE UNIQUE INDEX ... ON links(original_url) WHERE is_custom = 0`.
- **Rationale**: The database keeps enforcing FR-012 and concurrent-duplicate safety.
- **Alternatives**: Check only in application code (not safe across processes). Infer "custom" from slug length (wrong for six-character chosen slugs).

## R3. Slug validation

- **Decision**: One lookup pattern, `^[a-zA-Z0-9][a-zA-Z0-9-]{1,28}[a-zA-Z0-9]$`, for redirects, stats and chosen slugs. Reserved words are checked **only when creating**.
- **Rationale**: Every existing six-character slug matches the pattern. A slug generated before this feature could equal `health`, `static` or `assets`, and must keep working (FR-011).

## R4. Refusal codes

- **Decision**: `400 INVALID_SLUG` for non-text, badly formed or reserved; `409 SLUG_TAKEN` for a slug used by a different URL.
- **Rationale**: Matches FR-009 and reuses the existing code.

## R5. Request field

- **Decision**: Optional `slug` string. Missing, `null`, empty or whitespace-only means "generate". The URL is validated before the slug.
- **Rationale**: `null` conventionally means "not provided" in JSON; the spec does not list it as badly formed.

# Design

## Context

See `proposal.md` for motivation. Specs for this change are `link-create`, `link-stats`, and `link-redirect`.

LinkLite stores one row per slug in SQLite. Generated links are unique per `original_url` through the partial index `links_generated_url`. `LinkService` already takes an injectable `now()` clock. Redirects look up a slug and either 302 or 404. Stats load the same row and do not count clicks. Schema upgrades run at startup and currently stop at version 2.

Expiry cannot be a stored "already expired" flag without a job or a write on first open. The open path must compare the stored instant to the current time.

Create reuse now depends on the requested expiry, not on whether an existing generated link still redirects.

## Goals / Non-Goals

**Goals:**

- Persist an optional UTC expiry on each link and compute expired vs live at request time.
- Keep the existing JSON `{ code, message }` error contract, including 410.
- Upgrade existing databases without losing links or click counts.
- Honor a requested expiry on every create: never reuse a link in a way that drops or ignores that date.
- Keep at most one never-expiring generated link per URL, including under concurrent creates.

**Non-Goals:**

- Editing or clearing expiry after create.
- Releasing expired chosen slugs.
- A cleanup job, tombstones, or deleting expired rows.
- Local-time input or display.
- Changing slug format, click counting for live links, or authentication.

## Decisions

### Store nullable `expires_at` as canonical ISO-8601 UTC text

Add `expires_at TEXT` to `links`. `NULL` means the link never expires. On write, store `Date.toISOString()` so values sort and compare as UTC instants.

Alternative: store Unix milliseconds. Rejected because `created_at` is already ISO text and the API returns ISO strings.

### Compute expiry in the service with `now()`

A link is expired when `expires_at` is not null and `now() >= expires_at`. Create, redirect, HEAD, and stats all use that rule. No background worker.

Alternative: mark rows expired on a timer. Rejected: the user chose check-on-open, and a timer would still need an open-path check to avoid a live window.

### Reuse depends on the requested expiry

Generated create with a valid `expiresAt` always inserts a new row. Generated create with no expiry looks up a generated row for that URL whose `expires_at` is null. If none exists, insert a new permanent generated link. A live generated link that has an expiry is never reused.

Chosen slug create: if the slug is free, insert it with the requested expiry. If the slug exists for the same URL and the requested expiry equals the stored expiry, return the existing row. If the slug exists and the requested expiry differs, including null versus a date, return `409 SLUG_TAKEN` and leave the stored row unchanged.

Compare expiries as canonical ISO instants, treating omitted or blank request expiry as `null`.

Alternative: reuse any unexpired generated link and ignore a new date. Rejected: that hides the creator's requested expiry.

Alternative: update the existing row's expiry. Rejected: expiry is set at create time and is not edited later.

### Replace the generated-URL unique index with a permanent-only unique index

`links_generated_url` currently allows only one generated row per URL. That would block a second generated link when the first has an expiry, so it must be dropped.

Add `links_generated_permanent_url` unique on `original_url` where `is_custom = 0 AND expires_at IS NULL`. That keeps at most one never-expiring generated link per URL and still lets several expiring generated links coexist.

On permanent generated create, keep the current insert-and-reread race path against that index. On expiring generated create, insert without consulting that index.

Alternative: drop uniqueness entirely and serialize every generated create in a transaction. The partial unique index is smaller and matches the reuse rule.

Alternative: keep the old unique index and rewrite the expired row's URL. Rejected because it mutates history.

### Validate `expiresAt` at the boundary

Accept omitted, `null`, empty, or whitespace-only as no expiry. Otherwise require a string ISO-8601 instant ending in `Z` whose parsed time is strictly after `now()`. Reject with `400 INVALID_EXPIRY`. Check URL errors first, matching the current URL-before-slug order. Chosen-slug errors can stay after URL and expiry checks.

Alternative: accept offsets such as `+02:00`. Rejected: the contract is UTC instants ending in `Z`.

### Return 410 from the existing error path

Add `GONE` to the error-code union. `resolveLinkWithoutClick` throws `410 GONE` for an expired stored slug after the format and existence checks. Unknown slugs stay `404 NOT_FOUND`. GET uses the JSON error handler. HEAD stays body-empty at the HTTP layer as today.

Do not increment clicks on 410.

### Stats stay readable and expose expiry

`getLinkStats` still loads expired rows. Add `expiresAt` and `expired` to the JSON. The HTML page already fetches that JSON, so the badge is driven by `expired`. `GET /stats/:slug` still returns HTML when the row exists.

### Schema version 3 upgrade

Bump `SCHEMA_VERSION` to 3. In the existing startup transaction: add `expires_at` if missing, drop `links_generated_url`, create `links_generated_permanent_url`, set `user_version = 3`. Existing rows keep `expires_at` NULL, so the new unique index matches the old one-generated-link-per-URL rule until someone creates an expiring generated link. Click rows stay untouched.

Fresh databases create the version 3 schema directly.

### Web form sends UTC `expiresAt`

Add an optional expiry field labeled as UTC. Empty means omit or send empty. The page converts the entered value to an ISO-8601 `Z` string before `POST /api/links`. Local-time entry is out of scope for this change.

## Risks / Trade-offs

- [Several generated links for one URL] → Reuse only a never-expiring generated row; keep every other slug so old stats URLs still work.
- [Creator expects one short link per URL] → Document in the create contract that a request with expiry always mints a new generated slug.
- [Chosen slug retry with a different date] → 409, never overwrite `expires_at`.
- [Concurrent permanent generated creates] → Partial unique index on never-expiring generated URLs.
- [String compare of ISO timestamps with mixed precision] → Canonicalize stored values with `toISOString()` and compare parsed times, not raw strings.
- [HEAD 410 accidentally sending a JSON body] → Keep HEAD error responses empty, as with current HEAD 404.
- [Upgrade replaces the unique generated-URL index] → Version 3 tests cover reopen, preserved clicks, one permanent generated row per URL, and inserting an expiring generated row beside it.
- [Stats tests assert exact JSON] → Update those assertions for `expiresAt` and `expired`.

## Migration Plan

1. Deploy the version 3 startup upgrade. Existing links remain permanent.
2. No data backfill. No process restart beyond the normal app start that already opens the database.
3. Rollback: previous code ignores an extra nullable column if it selects named columns, but it would expect `links_generated_url` and schema version 2. Rollback is safe only if no URL has gained a second generated row. Prefer roll-forward.

## Open Questions

None. Remaining display details such as badge copy can follow the stats page style without changing the contract.

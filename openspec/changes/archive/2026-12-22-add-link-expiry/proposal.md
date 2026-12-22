# Proposal

## Why

Short links today last forever, so a campaign or temporary share cannot stop working on its own. LinkLite needs an optional expiry that a creator can set when the link is made.

## What Changes

- Creators MAY set an exact UTC date and time when creating a short link, on the web form and on `POST /api/links`.
- An omitted or empty expiry means the link never expires. Existing links stay permanent.
- The system MUST reject an expiry that is missing a valid UTC instant, or that is not strictly in the future.
- A create request that includes an expiry always creates a new short link. The requested date MUST NOT be ignored.
- A create request with no expiry reuses a generated link for that URL only when that link never expires.
- If a chosen slug already exists and the requested expiry differs from the stored expiry, the system MUST return 409.
- A link stops redirecting at its expiry instant. The check runs when the link is opened. There is no background cleanup job.
- Opening an expired link MUST return HTTP 410. The expired row stays in the database. Opening it MUST NOT count a click.
- The stats page and JSON stats endpoint still work for an expired link. The stats page shows an expired badge.
- A chosen slug stays reserved after expiry.
- **BREAKING** for generated-link uniqueness: a URL may have several generated slugs, including more than one that still redirects. At most one generated link per URL never expires.

## Capabilities

### New Capabilities

- `link-create`: Creating a short link, including an optional UTC expiry, validation of that expiry, and reuse of never-expiring generated links.
- `link-stats`: Viewing click statistics for a stored link, including expired links, and showing whether the link has expired.

### Modified Capabilities

- `link-redirect`: A live link still redirects. An expired stored slug returns 410 instead of 302 and does not record a click. Unknown slugs stay 404.

## Impact

- HTTP API: `POST /api/links` accepts optional `expiresAt`. Create and stats responses include expiry fields. `GET`/`HEAD /:slug` can return 410. A chosen slug reused with a different expiry returns 409.
- Web UI: optional expiry field on the shorten form; expired badge on the stats page.
- Storage: SQLite `links` gains a nullable expiry column. Schema upgrade must keep existing rows and click counts.
- Code: `src/db.ts`, `src/link-service.ts`, `src/routes/api.ts`, `src/routes/web.ts`, `src/errors.ts`, `public/index.html`, and related Vitest tests.
- No new dependencies. No background worker.

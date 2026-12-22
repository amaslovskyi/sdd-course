# Tasks

## 1. Schema and storage

- [x] 1.1 Add failing Vitest coverage for schema version 3: `expires_at` is nullable, version 2 databases keep links and click counts, `links_generated_url` is gone, one never-expiring generated row per URL is unique, and an expiring generated row can sit beside it. Confirm the new tests fail before implementation.
- [x] 1.2 Upgrade `LinkDatabase` to schema version 3 with nullable `expires_at`, replace the generated-URL unique index with a permanent-only unique index, and persist or read expiry on link rows. Verify the tests from 1.1 pass.

## 2. Create with optional expiry

- [x] 2.1 Add failing Vitest coverage for `expiresAt` parsing: omitted or blank means no expiry, a future `Z` instant is accepted, and past, equal-to-now, non-`Z`, or non-string values return `400 INVALID_EXPIRY`. Confirm the new tests fail before implementation.
- [x] 2.2 Implement expiry validation and include `expiresAt` on create responses. Verify the tests from 2.1 pass.
- [x] 2.3 Add failing Vitest coverage for create reuse: a request with expiry always creates a new generated link; a request with no date reuses only a never-expiring generated link and does not reuse a live expiring one; a chosen slug with the same expiry returns the existing link; a chosen slug with a different expiry returns 409 and does not change the stored date. Confirm the new tests fail before implementation.
- [x] 2.4 Implement create reuse so a requested expiry is never ignored: always insert a new generated link when `expiresAt` is present, reuse only a never-expiring generated link when it is absent, and return 409 when a chosen slug exists with a different expiry. Verify the tests from 2.3 pass.

## 3. Redirect and gone responses

- [x] 3.1 Add failing Vitest coverage for opening links: a future expiry still 302s and counts a GET click; at or after expiry GET returns `410` with `{ "code": "GONE", "message": "Short link has expired." }` and no click; HEAD of an expired slug returns 410 with an empty body; unknown slugs stay 404. Confirm the new tests fail before implementation.
- [x] 3.2 Check expiry on GET and HEAD `/:slug`, return 410 for expired stored slugs, and leave the row in place. Verify the tests from 3.1 pass.

## 4. Stats and web UI

- [x] 4.1 Add failing Vitest coverage for stats: JSON includes `expiresAt` and `expired`, expired slugs still return 200 with click counts, viewing stats does not count a click, and `/` plus the stats HTML still load. Confirm the new tests fail before implementation.
- [x] 4.2 Return `expiresAt` and `expired` from the stats API and keep HTML stats available for expired slugs. Verify the tests from 4.1 pass.
- [x] 4.3 Add an optional UTC expiry field to the shorten form, send it as `expiresAt`, and show an expired badge on the stats page from the JSON `expired` flag. Verify a web UI test sees the expiry field and badge markup.

## 5. Integration check

- [x] 5.1 Run `npm test` and `npm run typecheck` and verify both succeed.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.

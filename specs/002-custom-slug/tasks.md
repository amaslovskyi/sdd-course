---
description: "Task list for custom slugs"
---

# Tasks: Custom Slugs

**Input**: Design documents from `specs/002-custom-slug/`: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/http-api.md](./contracts/http-api.md), [quickstart.md](./quickstart.md)

**Tests**: Required (constitution I). Write each test first and see it fail, except where a task says it is a coverage test for behavior built earlier.

**Format**: `[ID] [P?] [Story] Description`. `[P]` = different file and no dependency on an unfinished task. Paths are from the repository root.

## Phase 1: Setup

- [X] T001 Run `npm install`, `npm test` and `npm run typecheck` using package.json and record that all pass before any change
- [X] T002 Before editing `src/`, create a pre-upgrade database for T023: start the current app with `DB_PATH=./data/pre-002.sqlite npm start`, create one link for `https://example.com/pre-upgrade`, open it twice, note its slug, then stop that server

## Phase 2: Foundational (blocks all stories)

**Purpose**: Schema upgrade, wider slug rules and the new error code.

- [X] T003 [P] Write failing tests in tests/integration/db-upgrade.test.ts using a temporary database file built with the 001 schema, links and daily_clicks rows: after opening it with `LinkDatabase`, every link and click count survives, `PRAGMA user_version` is 2, the foreign key still cascades and is enforced, and reopening changes nothing; a database holding an orphan click row makes the constructor throw and leaves the old tables and rows untouched
- [X] T004 [P] Write failing tests in tests/integration/db.test.ts: `insertLink(..., true)` allows several chosen links for one URL, a second generated link for a URL is rejected, `findGeneratedByUrl` never returns a chosen link, and slug uniqueness stays case-sensitive; rename the existing `findByOriginalUrl` use
- [X] T005 [P] Update tests/unit/url-validator.test.ts with failing tests: valid slugs include `abc`, `ab-123`, `a--b` and 30 characters; invalid include empty, 2 and 31 characters, `ab_123`, `-abc`, `abc-`; add tests for `parseChosenSlug` covering each rule in data-model.md "Chosen slug validation", including every reserved word in mixed case and `api-docs` as allowed
- [X] T006 Implement in src/db.ts the schema in data-model.md (`links.slug`, `links.original_url`, `links.created_at`, `links.is_custom`), the partial unique index, and the upgrade in research.md R1: set `PRAGMA foreign_keys = OFF` before `BEGIN IMMEDIATE`, re-check `user_version` inside the transaction, require an empty `foreign_key_check`, roll back on failure, then turn foreign keys on; add the `isCustom` argument (default false) to `insertLink` and rename `findByOriginalUrl` to `findGeneratedByUrl`; update the caller in src/link-service.ts (depends on T003, T004)
- [X] T007 Implement in src/url-validator.ts the slug pattern for `links.slug` from research.md R3 and `parseChosenSlug(raw: unknown): string | null` following data-model.md "Chosen slug validation", with the messages in contracts/http-api.md; reserved words are checked only here, never on lookup (depends on T005)
- [X] T008 Add `SLUG_TAKEN` to `ErrorCode` in src/errors.ts
- [X] T009 Update the expectations that the wider pattern changes in tests/integration/web-ui.test.ts (`/stats/bad` becomes `/stats/ab`), then run `npm test` and `npm run typecheck`

**Checkpoint**: Existing behavior works on the new schema.

## Phase 3: User Story 1 - Choose a Slug (P1) 🎯 MVP

**Goal**: A visitor gets a short link with exactly the slug they typed.

**Independent Test**: Submit a new URL with an unused slug, open the link, view its stats.

- [X] T010 [P] [US1] Write failing tests in tests/integration/shorten-api.test.ts for each row of data-model.md "With a chosen slug": `201` with the exact slug, `200` for the same URL and slug, `409 SLUG_TAKEN` for another URL with the existing link unchanged, `400 INVALID_SLUG` for a bad slug with nothing stored, a second link for an already shortened URL, and two simultaneous requests for one slug
- [X] T011 [P] [US1] Write failing tests in tests/integration/redirect.test.ts and tests/integration/stats.test.ts: `GET` and `HEAD` on a chosen slug such as `spring-sale` redirect, only `GET` counts, only that link's count rises, and both stats routes work
- [X] T012 [P] [US1] Write a failing test in tests/integration/web-ui.test.ts: the page has an optional `slug-input` field and a stats-path pattern that accepts dashed slugs
- [X] T013 [US1] Implement the chosen-slug path in `shortenUrl(rawUrl, rawSlug)` in src/link-service.ts: validate the URL first, then the slug; apply data-model.md "With a chosen slug", including re-reading the slug after a constraint error (depends on T010)
- [X] T014 [US1] Pass `payload.slug` to the service in src/routes/api.ts (depends on T013)
- [X] T015 [US1] In public/index.html add the "Custom slug (optional)" text field (`id="slug-input"`), send it as `slug`, keep both fields filled after a refusal, and widen the `/stats/:slug` pattern to the one in research.md R3 (depends on T012)

**Checkpoint**: `npm test` passes; chosen slugs work in the API and the web page.

## Phase 4: User Story 2 - Leave the Slug Empty (P1)

**Goal**: Without a slug, LinkLite behaves as before.

**Independent Test**: Submit with the slug omitted, empty, blank and `null`.

- [X] T016 [P] [US2] Add coverage tests to tests/integration/shorten-api.test.ts (built by T006, T007, T013): omitted, `""`, blank and `null` slugs generate six characters; a URL with a generated and a chosen link returns the generated one; a URL with only chosen links gets a new generated one
- [X] T017 [P] [US2] Write failing tests in tests/integration/link-service.test.ts using an injected slug generator: a generated reserved word (`health`) and a generated value already taken by a chosen link are both skipped
- [X] T018 [US2] In src/link-service.ts accept an optional slug generator in the constructor (default `generateSlug`) and skip reserved words when generating, exporting the reserved-word check from src/url-validator.ts (depends on T017)

**Checkpoint**: US1 and US2 both pass. This is the releasable increment.

## Phase 5: User Story 3 - Understand a Refusal (P2)

**Goal**: A refused slug comes with a clear reason.

**Independent Test**: Submit a taken, a reserved and a badly formed slug and read each message.

- [X] T019 [US3] Add coverage tests to tests/integration/shorten-api.test.ts (behavior built by T007, T008, T013): exact `{ code, message }` from contracts/http-api.md for taken, reserved and badly formed slugs; a number, array and object are `INVALID_SLUG`; a bad URL with a bad slug reports the URL error
- [X] T020 [US3] Fix any mismatch T019 finds in src/url-validator.ts or src/link-service.ts

## Phase 6: Polish

- [X] T021 [P] Update the comments that still say "6-character" or "UNIQUE original URLs" in src/url-validator.ts, src/db.ts and src/link-service.ts
- [X] T022 Run `npm test` and `npm run typecheck` using package.json
- [X] T023 Run the upgrade check in specs/002-custom-slug/quickstart.md on a copy of `data/pre-002.sqlite` from T002: the old link redirects, its earlier two clicks remain, and a second restart changes nothing
- [X] T024 Run the scenarios table in specs/002-custom-slug/quickstart.md and submit the form at `/` in a browser with and without a slug, using a throwaway `DB_PATH`

## Dependencies

- Setup → Foundational → US1 → US2 → US3 → Polish
- T002 must happen before T006, or there is no old-format database to test with.
- US2 and US3 depend on US1: their cases involve chosen links.
- Shared files (src/link-service.ts, tests/integration/shorten-api.test.ts) are edited one task at a time.

## Parallel Opportunities

- Foundational tests: T003, T004, T005
- US1 tests: T010, T011, T012
- US2 tests: T016, T017

T010, T016 and T019 share one file, so run them in phase order.

## Implementation Strategy

1. **MVP**: Phases 1–3 deliver chosen slugs.
2. **Release**: Add Phase 4 first, because US1 alone can still generate a reserved word.
3. **Finish**: Phases 5 and 6. Back up the real database before starting the new code on it.

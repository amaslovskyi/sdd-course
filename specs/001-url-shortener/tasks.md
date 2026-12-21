---

description: "Dependency-ordered, test-first task list for LinkLite URL Shortener"
---

# Tasks: LinkLite URL Shortener

**Input**: Design documents from `/specs/001-url-shortener/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/http-api.md`, `quickstart.md`

**Tests**: MANDATORY per `.specify/memory/constitution.md` (Principle I: Test-First with Vitest — every task starts with a failing test, and every HTTP endpoint has at least one failing-case test).

**Organization**: Tasks are grouped by user story (`US1`, `US2`, `US3`) to enable independent implementation and testing of each increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (`US1`, `US2`, `US3`) — used only in User Story phases
- Exact file paths are included in every task description

## Path Conventions

Single-project Node.js + TypeScript layout at repository root (`src/`, `public/`, `tests/`). Node 26 runs TypeScript directly (`npm start`, `npm run dev`); `tsc --noEmit` is used only for type checking (`npm run typecheck`).

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize Node.js 26, strict-mode TypeScript, Fastify, and Vitest with no build step or `dist/` directory.

- [X] T001 Initialize `package.json` with `"type": "module"`, scripts (`test`, `typecheck`, `dev`, `start`), runtime dependency `fastify`, and devDependencies `typescript`, `@types/node`, `vitest` in `package.json`
- [X] T002 [P] Create strict-mode no-emit TypeScript configuration (`"strict": true`, `"noEmit": true`, Node 26 native TypeScript settings) in `tsconfig.json`
- [X] T003 [P] Create Vitest configuration in `vitest.config.ts`
- [X] T004 [P] Create `.gitignore` ignoring `node_modules/` and `data/` in `.gitignore`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core modules (config, validation, slug generator, SQLite wrapper, error envelope, Fastify app factory) that MUST be complete before any user story begins.

**⚠️ CRITICAL**: Write failing Vitest tests first and verify they fail before implementing each module.

- [X] T005 [P] Write failing unit tests for environment config validation (`PORT`, `HOST`, `DB_PATH`, `BASE_URL` defaulting to `http://localhost:<PORT>`, invalid values rejected) in `tests/unit/config.test.ts`
- [X] T006 [P] Write failing unit tests for URL validation, standard normalization, `BASE_URL`-only self-referential rejection, and case-sensitive 6-character slug validation in `tests/unit/url-validator.test.ts`
- [X] T007 [P] Write failing unit tests for case-sensitive 6-character alphanumeric slug generation in `tests/unit/slug.test.ts`
- [X] T008 [P] Write failing integration tests for SQLite schema creation, `COLLATE BINARY` case-sensitivity, `UNIQUE` URL deduplication, and atomic `daily_clicks` upsert in `tests/integration/db.test.ts`
- [X] T009 [P] Implement `AppError` and canonical error codes (`INVALID_JSON`, `INVALID_URL`, `SELF_REFERENTIAL_URL`, `INVALID_SLUG`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`, `INTERNAL_ERROR`) per `contracts/http-api.md` in `src/errors.ts`
- [X] T010 [P] Implement environment config loader and boundary validator (`PORT`, `HOST`, `DB_PATH`, `BASE_URL` defaulting to `http://localhost:<PORT>`) in `src/config.ts` (makes T005 pass)
- [X] T011 [P] Implement URL validation/normalization and slug validation enforcing `links.original_url` and `links.slug` constraints from `data-model.md` in `src/url-validator.ts` (makes T006 pass)
- [X] T012 [P] Implement case-sensitive 6-character alphanumeric slug generator using `node:crypto` `randomInt` enforcing `links.slug` constraints from `data-model.md` in `src/slug.ts` (makes T007 pass)
- [X] T013 Implement `node:sqlite` (`DatabaseSync`) database wrapper and schema creation for `links` (`links.slug`, `links.original_url`, `links.created_at`) and `daily_clicks` (`daily_clicks.slug`, `daily_clicks.day`, `daily_clicks.count`) per `data-model.md` in `src/db.ts` (makes T008 pass)
- [X] T014 Write failing integration tests for Fastify app factory error and not-found handling (`400 INVALID_JSON`, `413 PAYLOAD_TOO_LARGE` for bodies > 16 KB / 16,384 bytes, `404 NOT_FOUND`, `500 INTERNAL_ERROR` with no stack traces) in `tests/integration/app-errors.test.ts`
- [X] T015 Implement Fastify app factory (`bodyLimit: 16384`) with JSON `{ code, message }` `setErrorHandler` (`400 INVALID_JSON`, `413 PAYLOAD_TOO_LARGE`, `500 INTERNAL_ERROR` with no stack traces) and `setNotFoundHandler` (`404 NOT_FOUND`) per `contracts/http-api.md` in `src/app.ts` (makes T014 pass)

**Checkpoint**: Foundation ready — `npm test` and `npm run typecheck` pass; user story implementation can begin.

---

## Phase 3: User Story 1 - Shorten a Long URL (Priority: P1) 🎯 MVP

**Goal**: Visitors can shorten a valid URL via `POST /api/links` or the static HTML form at `GET /`, receive a unique case-sensitive 6-character slug, get the existing link on duplicate submissions, and receive structured JSON errors on invalid, self-referential, non-JSON, or oversized inputs.

**Independent Test**: Submit new, duplicate (with normalization variations), invalid, self-referential, non-JSON, and oversized requests to `POST /api/links`, plus `GET /` and an unknown path; verify status codes, payloads, and deduplication without needing redirect or stats endpoints.

### Tests for User Story 1 ⚠️

> **NOTE: Write these tests FIRST and verify they FAIL before implementation.**

- [X] T016 [P] [US1] Write failing integration tests for `POST /api/links` (new link `201`, duplicate normalized URL `200`, concurrent duplicate safety, non-JSON/empty/malformed body `400 INVALID_JSON`, missing/invalid `url` `400 INVALID_URL`, self-link against `BASE_URL` `400 SELF_REFERENTIAL_URL`, oversized body > 16 KB `413 PAYLOAD_TOO_LARGE`, ignoring `Host` header) in `tests/integration/shorten-api.test.ts`
- [X] T017 [P] [US1] Write failing integration tests for `GET /` serving `public/index.html` (`200 text/html`) and unmatched route returning `404 NOT_FOUND` JSON in `tests/integration/web-ui.test.ts`

### Implementation for User Story 1

- [X] T018 [US1] Implement `shortenUrl` service method enforcing `links.original_url`, `links.slug` (with 10-attempt collision retry), and `links.created_at` constraints from `data-model.md`, handling concurrent duplicate races and deriving `shortUrl`/`statsUrl` strictly from `BASE_URL` in `src/link-service.ts`
- [X] T019 [US1] Implement `POST /api/links` route handler enforcing `contracts/http-api.md` (`400 INVALID_JSON`, `400 INVALID_URL`, `400 SELF_REFERENTIAL_URL`, `413 PAYLOAD_TOO_LARGE`, `201` new / `200` duplicate) in `src/routes/api.ts` (makes T016 pass)
- [X] T020 [P] [US1] Create single static HTML page with shorten-URL form, result display (`shortUrl` + `statsUrl`), inline JSON error display, and clear network-failure message per `contracts/http-api.md` in `public/index.html`
- [X] T021 [US1] Implement `GET /` static HTML route in `src/routes/web.ts` and register API/web routes in `src/app.ts` (makes T017 pass)

**Checkpoint**: User Story 1 (MVP) is independently functional and passing all Vitest tests.

---

## Phase 4: User Story 2 - Open a Short Link and Record a Click (Priority: P1)

**Goal**: Opening `GET /:slug` redirects (`302 Found`, `Cache-Control: no-store`) to the original URL and counts one click (including bots); `HEAD /:slug` redirects identically without counting a click; unknown or malformed slugs return `404 NOT_FOUND` JSON.

**Independent Test**: Create a short link, issue `GET /:slug` (including bot User-Agent) and `HEAD /:slug`, verify `302` redirect headers, case-sensitive slug lookup, exact click count increments (only on `GET`), and `404 NOT_FOUND` JSON for unknown/malformed slugs.

### Tests for User Story 2 ⚠️

> **NOTE: Write these tests FIRST and verify they FAIL before implementation.**

- [X] T022 [US2] Write failing integration tests for `GET /:slug` (`302 Found`, `Location`, `Cache-Control: no-store`, increments click including bots, case-sensitive lookup, unknown/malformed slug `404 NOT_FOUND`) and `HEAD /:slug` (`302 Found` redirect with zero clicks added; unknown/malformed slug `404 NOT_FOUND`) in `tests/integration/redirect.test.ts`

### Implementation for User Story 2

- [X] T023 [US2] Implement `resolveLinkAndRecordClick` and `resolveLinkWithoutClick` service methods updating `daily_clicks.slug`, `daily_clicks.day`, and `daily_clicks.count` per `data-model.md` on `GET` only in `src/link-service.ts`
- [X] T024 [US2] Implement `GET /:slug` and `HEAD /:slug` route handlers per `contracts/http-api.md` in `src/routes/web.ts` (makes T022 pass)

**Checkpoint**: User Stories 1 and 2 are both independently functional and passing all Vitest tests.

---

## Phase 5: User Story 3 - View Short Link Click Statistics (Priority: P2)

**Goal**: Anyone can inspect all-time total clicks and the 7-day UTC daily click breakdown via `GET /api/links/:slug/stats` (JSON) or `GET /stats/:slug` (same static `public/index.html`), with `400 INVALID_SLUG` or `404 NOT_FOUND` JSON errors for invalid or unknown slugs.

**Independent Test**: Seed clicks across multiple days (including >7 days ago and zero-click days), request `GET /api/links/:slug/stats` and `GET /stats/:slug`, verify exact totals, 7 chronological UTC day entries, case-sensitivity, and `400`/`404` JSON error responses.

### Tests for User Story 3 ⚠️

> **NOTE: Write these tests FIRST and verify they FAIL before implementation.**

- [X] T025 [P] [US3] Write failing integration tests for `GET /api/links/:slug/stats` (`200 OK` with `totalClicks` and 7 chronological UTC `last7Days` entries, zero-click link, clicks older than 7 days counted in total only, malformed slug `400 INVALID_SLUG`, unknown slug `404 NOT_FOUND`, case-sensitivity) in `tests/integration/stats.test.ts`
- [X] T026 [P] [US3] Add failing integration tests for `GET /stats/:slug` (`200 text/html` for existing slug, `400 INVALID_SLUG` JSON for malformed slug, `404 NOT_FOUND` JSON for unknown slug) in `tests/integration/web-ui.test.ts`

### Implementation for User Story 3

- [X] T027 [US3] Implement `getLinkStats` service method aggregating `daily_clicks.count` across all time and last 7 UTC `daily_clicks.day` buckets per `data-model.md` in `src/link-service.ts`
- [X] T028 [US3] Implement `GET /api/links/:slug/stats` route handler per `contracts/http-api.md` in `src/routes/api.ts` (makes T025 pass)
- [X] T029 [US3] Add `/stats/:slug` view mode (fetching `GET /api/links/:slug/stats`, rendering `shortUrl`, `originalUrl`, `totalClicks`, 7-day table, link back to `/`, JSON error display, and network-failure message) to `public/index.html` and add `GET /stats/:slug` route handler in `src/routes/web.ts` (makes T026 pass)

**Checkpoint**: All three user stories are independently functional and passing all Vitest tests.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Wire production entrypoint, verify strict-mode type checking, and validate end-to-end quickstart scenarios.

- [X] T030 Write failing smoke test for server startup (with SQLite file creation) and graceful shutdown in `tests/integration/entrypoint.test.ts`
- [X] T031 Implement server entrypoint loading validated env config, creating SQLite parent directory if needed, opening SQLite DB, starting Fastify, and handling graceful shutdown (`SIGINT`/`SIGTERM`) in `src/index.ts` (makes T030 pass)
- [X] T032 Run full Vitest suite (`npm test`), strict TypeScript type check (`npm run typecheck`), and validate all 5 end-to-end scenarios in `specs/001-url-shortener/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — starts immediately.
- **Phase 2 (Foundational)**: Depends on Phase 1 — blocks all user story phases (`US1`, `US2`, `US3`).
- **Phase 3 (US1 - P1 MVP)**: Depends on Phase 2.
- **Phase 4 (US2 - P1)**: Depends on Phase 2 (and shares `src/link-service.ts` / `src/routes/web.ts` with US1).
- **Phase 5 (US3 - P2)**: Depends on Phase 2 (and shares `src/link-service.ts`, `src/routes/api.ts`, `src/routes/web.ts`, `public/index.html` with US1/US2).
- **Phase 6 (Polish)**: Depends on Phases 3, 4, and 5.

### Within Each Phase (Test-First Rule)

1. Write failing Vitest tests and confirm they fail.
2. Implement the minimal code to make tests pass.
3. Keep files small and modular (<200 lines), run `npm test` and `npm run typecheck` at each checkpoint.

### Parallel Opportunities

- **Phase 1**: `T002`, `T003`, `T004` can run in parallel after `T001`.
- **Phase 2**: Tests `T005`, `T006`, `T007`, `T008` can be written in parallel; independent modules `T009`, `T010`, `T011`, `T012` can be implemented in parallel.
- **Phase 3 (US1)**: `T016` and `T017` can be written in parallel; `T020` (`public/index.html`) can be written in parallel with `T018`/`T019`.
- **Phase 5 (US3)**: `T025` and `T026` can be written in parallel.

### Parallel Example: Phase 2 Foundational Tests

```bash
# Write all four foundational test files in parallel before implementing src/:
Task: "T005 [P] Write failing unit tests for env config in tests/unit/config.test.ts"
Task: "T006 [P] Write failing unit tests for URL/slug validation in tests/unit/url-validator.test.ts"
Task: "T007 [P] Write failing unit tests for slug generation in tests/unit/slug.test.ts"
Task: "T008 [P] Write failing integration tests for SQLite wrapper in tests/integration/db.test.ts"
```

## Implementation Strategy

### MVP First (User Story 1 + User Story 2)
1. Complete Phase 1 (Setup) and Phase 2 (Foundational).
2. Complete Phase 3 (US1 — Shorten a Long URL) → validate independently.
3. Complete Phase 4 (US2 — Redirect & Click Counting) → validate independently.
4. Complete Phase 5 (US3 — 7-Day Click Statistics) → validate independently.
5. Complete Phase 6 (Entrypoint + Full Verification).

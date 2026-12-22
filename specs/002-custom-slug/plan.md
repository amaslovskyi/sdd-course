# Implementation Plan: Custom Slugs

**Branch**: `002-custom-slug` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-custom-slug/spec.md`. User direction: same stack as feature 001.

## Summary

Add an optional `slug` to `POST /api/links` and the web form. The `links` table gains an `is_custom` flag, and "one link per URL" narrows to "one *generated* link per URL". Existing databases are upgraded in place at startup by rebuilding `links` without losing click counts ([research.md](./research.md), R1).

## Technical Context

**Language/Version**: TypeScript strict mode, run directly by Node.js 26; `tsc --noEmit` for type checks

**Primary Dependencies**: `fastify` (runtime); `typescript`, `@types/node`, `vitest` (dev). **No new dependencies.**

**Storage**: SQLite via built-in `node:sqlite` (`DatabaseSync`, WAL); schema version tracked with `PRAGMA user_version`

**Testing**: Vitest with `app.inject()`; `:memory:` databases, plus a temporary file for the upgrade test

**Target Platform**: Node.js HTTP server (macOS / Linux)

**Project Type**: Single-project web service with one static HTML page

**Performance Goals**: Unchanged from 001

**Constraints**: Existing links and click counts must survive the upgrade (FR-011, SC-004); JSON `{ code, message }` errors; 16 KB body limit

**Scale/Scope**: Single-node service; no new endpoints or tables

## Constitution Check

| Principle | How this plan meets it | Pre-design | Post-design |
|-----------|------------------------|------------|-------------|
| I. Test-First with Vitest | Each change starts with a failing test, including error cases and the upgrade | PASS | PASS |
| II. Validate Every Input | `slug` is type, format and reserved-word checked before any database use | PASS | PASS |
| III. JSON Error Contract | `INVALID_SLUG` (400) and new `SLUG_TAKEN` (409) go through `AppError` | PASS | PASS |
| IV. Dependency Discipline | No new dependencies | PASS | PASS |
| V. Zero Secrets | No secrets involved; nothing new is logged | PASS | PASS |
| VI. Simple Over Clever | One new column, one index, one upgrade step; no migration framework | PASS | PASS |

The one non-obvious piece is the table rebuild, justified in research R1.

## Project Structure

### Documentation (this feature)

```text
specs/002-custom-slug/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md     # changes to the 001 contract
└── tasks.md                  # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── db.ts              # is_custom column, partial unique index, upgrade step, generated-only URL lookup
├── url-validator.ts   # wider slug pattern, chosen-slug validation, reserved words
├── link-service.ts    # chosen-slug path; generator skips reserved words
├── errors.ts          # add SLUG_TAKEN
└── routes/api.ts      # pass payload.slug through
public/index.html      # optional slug field; wider stats-path pattern
tests/
├── unit/url-validator.test.ts
└── integration/       # db, shorten-api, redirect, stats, web-ui
```

**Structure Decision**: Keep the 001 layout; no new source modules.

## Existing Behavior That Changes

- **Slug checks widen** from exactly 6 alphanumerics to 3–30 with dashes. Existing tests that expect `abc`, `abc1234`, `ab-123` or `/stats/bad` to be `INVALID_SLUG` must be updated.
- **A `slug` field in `POST /api/links`** was ignored before and is now honored.
- **The upgrade is one-way in practice**: older code can still open an upgraded database but cannot serve chosen slugs. Back up the database file before the first start.

## Complexity Tracking

None. All gates pass.

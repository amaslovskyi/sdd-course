# Implementation Plan: LinkLite URL Shortener

**Branch**: `001-url-shortener` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `specs/001-url-shortener/spec.md`

## Summary

LinkLite is a minimal URL shortener built with strict-mode TypeScript on Node.js, Fastify for HTTP routing, a single-file SQLite database using Node's built-in `node:sqlite` (`DatabaseSync`), Vitest for test-first verification, and a single static HTML page (`public/index.html`) for both URL submission and 7-day click statistics.

## Technical Context

**Language/Version**: TypeScript (strict mode: `"strict": true`, `"noEmit": true`; executed directly by Node.js `v26.15.0`, `tsc --noEmit` for type-checking only)  
**Primary Dependencies**: `fastify` (runtime); `typescript`, `@types/node`, `vitest` (dev)  
**Storage**: Single-file SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`, WAL mode)  
**Testing**: Vitest (`vitest run`) using `app.inject()` and `:memory:` SQLite  
**Target Platform**: Node.js HTTP server (macOS / Linux)  
**Project Type**: Single-project web service with one static HTML UI file  
**Performance Goals**: Shorten response under 2s (p99); redirect response under 1s (`SC-001`, `SC-004`)  
**Constraints**: No accounts, custom domains, custom slugs, QR codes, or link expiry (`FR-011`); 16 KB (16,384 bytes) max request body limit; JSON `{ code, message }` on all errors; no secrets in code or logs  
**Scale/Scope**: Single-node service; 5 HTTP endpoints, 2 SQLite tables, 1 static HTML file

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate Requirement | Pre-Design | Post-Design | Notes |
|-----------|------------------|------------|-------------|-------|
| **I. Test-First with Vitest** | Failing Vitest test before implementation; every endpoint has at least one failing-case test | PASS | PASS | Planned unit + integration suites cover every endpoint's success and error paths |
| **II. Validate Every Input** | Validate request bodies, path params, and env vars at boundary | PASS | PASS | `config.ts` validates env; `url-validator.ts` validates URLs and `:slug` params |
| **III. Consistent JSON Error Contract** | Every error returns JSON `{ code, message }` with appropriate HTTP status | PASS | PASS | `AppError` + Fastify `setErrorHandler` and `setNotFoundHandler` enforce `{ code, message }` |
| **IV. Dependency Discipline** | No new dependencies without explicit reason in `plan.md`; prefer Node built-ins | PASS | PASS | Only 1 runtime dep (`fastify`) and 3 dev deps; uses `node:sqlite`, `node:crypto`, `node:fs`, `URL` |
| **V. Zero Secrets in Code or Logs** | No hardcoded secrets or sensitive data in source, VCS, logs, or errors | PASS | PASS | Public app with no auth secrets; env config only; sanitized error responses |
| **VI. Simple Over Clever** | Simple, modular code; no premature abstractions | PASS | PASS | Flat `src/` modules, raw SQL prepared statements, single `public/index.html` |

### Dependency Justification Table

| Package | Kind | Reason Needed | Simpler Alternative Considered |
|---------|------|---------------|--------------------------------|
| `fastify` | Runtime | User-specified HTTP framework; provides routing, JSON serialization, error/not-found hooks, and `inject()` for socket-free Vitest endpoint tests | Raw `node:http` (excluded by user prompt requiring Fastify) |
| `typescript` | Dev | User-specified & Constitution-mandated strict-mode type checker (`tsc --noEmit`, no build/emit step; Node 26 runs `.ts` directly via `npm start` and `npm run dev`) | Plain JS (excluded by Constitution) |
| `@types/node` | Dev | Required type definitions for `node:sqlite`, `node:crypto`, `node:fs`, `node:path`, `process.env` under `strict: true` | Manual `.d.ts` stubs (error-prone) |
| `vitest` | Dev | User-specified & Constitution-mandated test runner | `node:test` (excluded by Constitution requiring Vitest) |

## Project Structure

### Documentation (this feature)

```text
specs/001-url-shortener/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── http-api.md      # HTTP & static UI contract
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
package.json
tsconfig.json
vitest.config.ts
public/
└── index.html              # Single static HTML page (shorten form + stats view)
src/
├── index.ts                # Entrypoint: loads env config, opens SQLite DB, starts Fastify server
├── config.ts               # Env validation (PORT, HOST, DB_PATH, BASE_URL)
├── app.ts                  # Fastify app factory, JSON error/not-found handlers, route registration
├── db.ts                   # node:sqlite DatabaseSync wrapper, schema init, prepared queries
├── url-validator.ts        # URL validation, self-referential check, normalization, slug validation
├── slug.ts                 # Case-sensitive 6-char alphanumeric slug generator (node:crypto)
├── link-service.ts         # Shorten, deduplicate, redirect+click, and 7-day stats business logic
├── errors.ts               # AppError class and canonical error codes
└── routes/
    ├── api.ts              # POST /api/links, GET /api/links/:slug/stats
    └── web.ts              # GET /, GET /stats/:slug, GET /:slug, HEAD /:slug
tests/
├── unit/
│   ├── url-validator.test.ts
│   ├── slug.test.ts
│   └── config.test.ts
└── integration/
    ├── db.test.ts
    ├── shorten-api.test.ts
    ├── redirect.test.ts
    ├── stats.test.ts
    └── web-ui.test.ts
```

**Structure Decision**: Single-project Node.js + TypeScript layout with flat, focused modules under `src/` (each well under 200 lines), one static `public/index.html` UI file, and unit + integration Vitest suites under `tests/`.

## Complexity Tracking

None — all Constitution Check gates pass with zero violations.

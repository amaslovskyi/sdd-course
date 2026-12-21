# Technical Research: LinkLite URL Shortener

**Feature Branch**: `001-url-shortener`  
**Date**: 2026-12-21  
**Spec**: [spec.md](./spec.md)

## 1. SQLite Driver (`node:sqlite` built-in `DatabaseSync`)

- **Decision**: Use Node.js 26's built-in `node:sqlite` (`DatabaseSync`) with WAL mode (`PRAGMA journal_mode = WAL`) and foreign keys enabled (`PRAGMA foreign_keys = ON`) backed by a single SQLite file (default `./data/linklite.sqlite`, or `:memory:` in Vitest).
- **Rationale**: Requires zero third-party runtime dependencies and no native C++ addon compilation (`better-sqlite3`). Synchronous prepared statements fit Fastify's single-process request lifecycle cleanly, support single-file SQLite storage, and satisfy Constitution Principle IV (prefer standard Node.js APIs).
- **Alternatives considered**:
  - `better-sqlite3`: Adds a native C++ dependency and build toolchain requirements.
  - `sqlite3`: Callback-based API and extra runtime dependency.
  - Drizzle / Prisma ORM: Unnecessary abstraction layer for two tables, violating Constitution Principle VI (Simple Over Clever).

## 2. HTTP Server (`fastify`)

- **Decision**: Use `fastify` as the sole runtime dependency, leveraging `app.inject()` for fast in-process endpoint tests in Vitest and custom `setErrorHandler` / `setNotFoundHandler` hooks to guarantee `{ code, message }` JSON error responses on all `4xx`/`5xx` failures.
- **Rationale**: Explicitly requested by the user; provides clean route registration, typed request handling, and socket-free HTTP integration testing via `inject()`.
- **Alternatives considered**:
  - Raw `node:http`: User explicitly requested Fastify.
  - Express: Heavier legacy middleware model and not requested.

## 3. Static UI Delivery (Single `public/index.html` via `node:fs`)

- **Decision**: Serve a single self-contained static HTML file (`public/index.html`, with minimal inline CSS and vanilla JavaScript) for both `GET /` (URL shortening form) and `GET /stats/:slug` (stats view, after verifying the slug is valid and exists). Read the HTML file once at startup via `node:fs`.
- **Rationale**: Directly satisfies "one static HTML page for the UI", avoids adding `@fastify/static` or any frontend build pipeline, and allows `GET /stats/:slug` to return structured JSON `400`/`404` errors when a slug is malformed or unknown.
- **Alternatives considered**:
  - `@fastify/static`: Extra dependency just to serve one file.
  - SPA bundler (React/Vite): Adds unnecessary build complexity and dependencies, violating Constitution Principles IV and VI.
  - Separate HTML templates per route: Contradicts the single static HTML page constraint.

## 4. URL Validation & Normalization (Built-in `URL` Parser)

- **Decision**: Implement a pure `validateAndNormalizeUrl(raw, selfHosts)` helper using Node's standard WHATWG `URL` parser. Validation steps:
  1. Verify input is a non-empty string after trimming whitespace.
  2. Enforce maximum length of 2,048 characters.
  3. Parse with `new URL(trimmed)`.
  4. Require `protocol === "http:" || protocol === "https:"`.
  5. Require a non-empty `hostname`.
  6. Reject self-referential hosts matching the configured `BASE_URL` host (defaults to `http://localhost:<PORT>`, compared case-insensitively; never uses the incoming `Host` header).
  7. Normalize via `url.href` (lowercases scheme and host, normalizes default root trailing slash and default ports, and preserves path, query string, and fragment).
- **Rationale**: Zero extra dependencies (no `zod` or `validator`), implements Clarification Q2 (standard URL normalization) and Q3 (reject self-referential URLs), and produces deterministic `{ code, message }` validation errors.
- **Alternatives considered**:
  - `zod`: Unnecessary dependency for validating two simple inputs (URL string and 6-char slug).
  - Regex-only URL validation: Error-prone on edge cases and normalization.

## 5. Case-Sensitive 6-Character Slug Generation (`node:crypto`)

- **Decision**: Generate 6-character slugs from the 62-character alphanumeric alphabet `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz` using `node:crypto` `randomInt(0, 62)`. Retry on SQLite primary-key collision (up to 10 attempts). Store slugs with `COLLATE BINARY` in SQLite.
- **Rationale**: Uses built-in cryptographic randomness, provides $62^6 \approx 56.8\text{ billion}$ unique slugs, enforces case-sensitivity per Clarification Q4, and requires zero extra dependencies.
- **Alternatives considered**:
  - `nanoid`: Extra runtime dependency for a 10-line function.
  - Sequential base62 IDs: Predictable and enumerable.

## 6. Click Counting & 7-Day Aggregation (`daily_clicks` + `302` `no-store`)

- **Decision**: Record clicks via an atomic SQLite upsert into `daily_clicks (slug, day, count)` keyed by UTC date (`YYYY-MM-DD`), counting all opens including bots (Clarification Q5). Respond to `GET /:slug` with `302 Found`, `Location: <original_url>`, and `Cache-Control: no-store`. Compute `totalClicks` with `SUM(count)` and `last7Days` by merging query results into the 7 consecutive UTC dates ending today.
- **Rationale**: Aligns with `spec.md` Key Entities (`Short Link`, `Daily Clicks`), avoids unbounded per-click event rows while preserving exact daily counts, and prevents browser redirect caching from skipping click counts.
- **Alternatives considered**:
  - Individual `clicks` event table: More storage growth for identical aggregated output.
  - `301 Moved Permanently`: Browsers cache permanently and bypass the server on repeat opens.

## 7. TypeScript & Test Tooling (`typescript`, `@types/node`, `vitest`)

- **Decision**: Use TypeScript with `"strict": true` and `"noEmit": true` in `tsconfig.json`, relying on Node.js 26's native TypeScript execution to run `src/index.ts` directly with no build step or `dist/` directory (`npm start` runs `node src/index.ts`, `npm run dev` runs `node --watch src/index.ts`). Use `tsc --noEmit` (`npm run typecheck`) solely for static type checking, and `vitest` for unit and integration tests against `src/` using in-memory SQLite (`:memory:`).
- **Rationale**: Eliminates the build step and `dist/` output entirely, keeps `devDependencies` to 3 essential packages, and maintains a fast, strict-mode-verified development and test loop.
- **Alternatives considered**:
  - Emitting compiled JavaScript to `dist/` with `tsc`: Unnecessary because Node.js 26 executes TypeScript directly.
  - Adding `tsx`, `ts-node`, `supertest`, or `eslint`: Unnecessary for minimal v1 scope; Node 26 runs `.ts` natively (`--watch` for dev) and Fastify `inject()` replaces `supertest`.

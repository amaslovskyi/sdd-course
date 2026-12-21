# Quickstart & Validation Guide: LinkLite URL Shortener

**Feature Branch**: `001-url-shortener`  
**Date**: 2026-12-21  
**Spec**: [spec.md](./spec.md) | **API Contract**: [http-api.md](./contracts/http-api.md) | **Data Model**: [data-model.md](./data-model.md)

## Prerequisites

- **Node.js**: `v26+` (provides built-in `node:sqlite`)
- **npm**: `v11+`

## Environment Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port (`1`-`65535`) |
| `HOST` | `127.0.0.1` | Bind address |
| `DB_PATH` | `./data/linklite.sqlite` | Path to the single SQLite database file (or `:memory:` for tests) |
| `BASE_URL` | `http://localhost:<PORT>` | Public base URL used exclusively for generated `shortUrl`/`statsUrl` and self-link checks (never uses the `Host` header) |

## Setup, Test, and Run

Node.js 26 runs TypeScript directly — no build step or `dist/` directory is needed.

```bash
# 1. Install dependencies
npm install

# 2. Run all Vitest unit and integration tests
npm test

# 3. Type-check TypeScript in strict mode (no emit)
npm run typecheck

# 4. Run locally with auto-reload during development
npm run dev

# 5. Start the server directly with Node.js
npm start
```

## End-to-End Validation Scenarios

With the server running on `http://127.0.0.1:3000`:

1. **Shorten a valid URL**:
   - `POST /api/links` with `{"url":"https://example.com/docs"}` returns `201 Created` with a 6-character `slug`, `shortUrl`, and `statsUrl`.
2. **Duplicate URL returns existing short link**:
   - `POST /api/links` with `{"url":"HTTPS://EXAMPLE.COM/docs"}` returns `200 OK` with the exact same `slug`.
3. **Invalid and self-referential URLs return JSON error**:
   - `POST /api/links` with `{"url":"ftp://example.com"}` returns `400` with `{"code":"INVALID_URL","message":"..."}`.
   - `POST /api/links` with `{"url":"http://127.0.0.1:3000/abc123"}` returns `400` with `{"code":"SELF_REFERENTIAL_URL","message":"..."}`.
4. **Open short link redirects and counts a click**:
   - `GET /<slug>` returns `302 Found` with `Location: https://example.com/docs` and `Cache-Control: no-store`.
   - Repeated `GET /<slug>` requests increment the click count each time.
5. **Stats API, HTML stats page, and unknown slug error**:
   - `GET /api/links/<slug>/stats` returns `200 OK` with `totalClicks` and 7 chronological UTC entries in `last7Days`.
   - `GET /` and `GET /stats/<slug>` return `200 OK` (`text/html`) serving `public/index.html`.
   - `GET /api/links/NoSuch/stats` and `GET /NoSuch` return `404` with `{"code":"NOT_FOUND","message":"..."}`.

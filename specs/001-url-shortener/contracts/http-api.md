# HTTP & UI Contracts: LinkLite URL Shortener

**Feature Branch**: `001-url-shortener`  
**Date**: 2026-12-21  
**Spec**: [spec.md](../spec.md)

## Error Contract (All Endpoints)

Every error response across all routes MUST return `Content-Type: application/json; charset=utf-8` with the following body structure and no stack traces or internal details:

```json
{
  "code": "ERROR_CODE",
  "message": "Human-readable explanation of what went wrong."
}
```

### Canonical Error Codes

| HTTP Status | `code` | When Returned |
|-------------|--------|---------------|
| `400` | `INVALID_JSON` | Non-JSON `Content-Type`, malformed JSON body, empty body, or non-object payload on `POST /api/links` |
| `400` | `INVALID_URL` | Missing `url` field, empty, non-string, >2,048 chars, malformed URL, missing host, or non-`http`/`https` scheme |
| `400` | `SELF_REFERENTIAL_URL` | Submitted URL points to LinkLite's configured `BASE_URL` host |
| `400` | `INVALID_SLUG` | Slug does not match `^[a-zA-Z0-9]{6}$` on `/api/links/:slug/stats` or `/stats/:slug` |
| `404` | `NOT_FOUND` | Unknown slug or unmatched route/method |
| `413` | `PAYLOAD_TOO_LARGE` | Request body exceeds the 16 KB (16,384 bytes) maximum payload size |
| `500` | `INTERNAL_ERROR` | Unexpected server or database failure |

---

## Endpoints

### 1. `POST /api/links` — Shorten a Long URL

- **Request**:
  - Header: `Content-Type: application/json`
  - Body:
    ```json
    {
      "url": "https://example.com/some/long/path"
    }
    ```
- **Responses**:
  - **`201 Created`** (newly created short link):
    ```json
    {
      "slug": "aB3xY9",
      "originalUrl": "https://example.com/some/long/path",
      "shortUrl": "http://localhost:3000/aB3xY9",
      "statsUrl": "http://localhost:3000/stats/aB3xY9",
      "createdAt": "2026-12-21T21:55:00.000Z"
    }
    ```
  - **`200 OK`** (duplicate URL already shortened):
    - Identical JSON payload returning the existing `slug`, `originalUrl`, `shortUrl`, `statsUrl`, and `createdAt`.
  - **`400 Bad Request`**:
    - Non-JSON `Content-Type`, empty body, malformed JSON, or non-object body → `{ "code": "INVALID_JSON", "message": "..." }`
    - Missing `url` field or invalid URL value → `{ "code": "INVALID_URL", "message": "..." }`
    - URL pointing to `BASE_URL` host → `{ "code": "SELF_REFERENTIAL_URL", "message": "..." }`
  - **`413 Payload Too Large`** (request body > 16 KB / 16,384 bytes): `{ "code": "PAYLOAD_TOO_LARGE", "message": "..." }`
- **Base URL Rule**: `shortUrl` and `statsUrl` are always derived from `BASE_URL` (defaults to `http://localhost:<PORT>`), and the self-referential check compares only against `BASE_URL` — never the incoming `Host` header.

---

### 2. `GET /:slug` & `HEAD /:slug` — Redirect (Count Click on `GET` Only)

- **Path Parameter**: `slug` (case-sensitive 6-character alphanumeric string).
- **Responses**:
  - **`302 Found`**:
    - `Location: <originalUrl>`
    - `Cache-Control: no-store`
    - Side effect on `GET /:slug`: Increments `daily_clicks` for `(slug, today_utc)` by `1`.
    - Side effect on `HEAD /:slug`: Returns the same `302 Found` redirect headers with an empty body and does **not** increment `daily_clicks`.
  - **`404 Not Found`**:
    - Returned when `slug` does not exist in `links`, or when a path does not match a valid 6-character slug (e.g., `/unknown-path`).
    - Body: `{ "code": "NOT_FOUND", "message": "Short link not found." }`

---

### 3. `GET /api/links/:slug/stats` — Get Click Statistics (JSON)

- **Path Parameter**: `slug` (`^[a-zA-Z0-9]{6}$`, case-sensitive).
- **Responses**:
  - **`200 OK`**:
    ```json
    {
      "slug": "aB3xY9",
      "originalUrl": "https://example.com/some/long/path",
      "shortUrl": "http://localhost:3000/aB3xY9",
      "statsUrl": "http://localhost:3000/stats/aB3xY9",
      "createdAt": "2026-12-21T21:55:00.000Z",
      "totalClicks": 14,
      "last7Days": [
        { "date": "2026-12-15", "clicks": 0 },
        { "date": "2026-12-16", "clicks": 2 },
        { "date": "2026-12-17", "clicks": 0 },
        { "date": "2026-12-18", "clicks": 5 },
        { "date": "2026-12-19", "clicks": 1 },
        { "date": "2026-12-20", "clicks": 3 },
        { "date": "2026-12-21", "clicks": 3 }
      ]
    }
    ```
  - **`400 Bad Request`**: `{ "code": "INVALID_SLUG", "message": "..." }`
  - **`404 Not Found`**: `{ "code": "NOT_FOUND", "message": "..." }`

---

### 4. `GET /` — Static Home Page (Shorten Form)

- **Response**:
  - **`200 OK`**: `Content-Type: text/html; charset=utf-8` serving `public/index.html`.

---

### 5. `GET /stats/:slug` — Static Stats Page

- **Path Parameter**: `slug` (`^[a-zA-Z0-9]{6}$`, case-sensitive).
- **Responses**:
  - **`200 OK`**: `Content-Type: text/html; charset=utf-8` serving `public/index.html` when `slug` exists.
  - **`400 Bad Request`**: `{ "code": "INVALID_SLUG", "message": "..." }` when `slug` is malformed.
  - **`404 Not Found`**: `{ "code": "NOT_FOUND", "message": "..." }` when `slug` does not exist.

---

## Single Static HTML UI Contract (`public/index.html`)

- Self-contained single HTML file with inline CSS and vanilla JavaScript (zero external CDN or build dependencies).
- **When loaded at `/`**:
  - Renders a URL input form and submit button.
  - Submits `POST /api/links` with `{ "url": ... }`.
  - Displays the returned `shortUrl` and clickable `statsUrl` on success, the JSON `message` on `4xx`/`5xx` errors, or a clear network error message if the request fails due to a network error.
- **When loaded at `/stats/:slug`**:
  - Extracts `:slug` from `window.location.pathname`.
  - Fetches `GET /api/links/:slug/stats`.
  - Displays `shortUrl`, `originalUrl`, `totalClicks`, and a 7-row breakdown of `last7Days` (`date` and `clicks`), plus a link back to `/`; displays the JSON `message` on `4xx`/`5xx` errors or a clear network error message if the network fails.

# HTTP & UI Contract Changes: Custom Slugs

Changes to the [001 contract](../../001-url-shortener/contracts/http-api.md). Anything not listed is unchanged.

## `POST /api/links`

```json
{ "url": "https://example.com/spring", "slug": "spring-sale" }
```

`slug` is optional. Missing, `null`, empty or blank means a generated slug.

| Status | When | Body |
|--------|------|------|
| `201` | New link created | Same shape as 001 |
| `200` | Same URL and slug already exist, or no slug and the URL has a generated link | Same shape as 001 |
| `400 INVALID_SLUG` | `slug` is not a string, is badly formed or is reserved | `{ code, message }` |
| `409 SLUG_TAKEN` | `slug` belongs to a different URL | `{ code, message }` |

Body and URL errors from 001 are checked first.

Messages:
- Format: "Slug must be 3 to 30 letters, digits or dashes, and must not start or end with a dash."
- Reserved: "This slug is not available."
- Taken: "This slug is already taken."

## Slug paths

`GET|HEAD /:slug`, `GET /stats/:slug` and `GET /api/links/:slug/stats` accept 3–30 characters matching the slug pattern. Error behavior for bad or unknown slugs is as in 001 (`404` on redirect; `400 INVALID_SLUG` or `404 NOT_FOUND` on stats).

## Web page

- The form gains an optional text field, "Custom slug (optional)", sent as `slug`.
- A refusal shows the JSON `message`; the typed URL and slug stay in the form.
- The stats view recognizes `/stats/:slug` with the wider pattern.

# Quickstart: Validating Custom Slugs

Setup and environment variables are as in the [001 quickstart](../001-url-shortener/quickstart.md).

```bash
npm install
npm test
npm run typecheck
```

## Upgrade check (existing data)

1. **Before** switching to the new code, start the server, create a link, open it twice, and stop the server.
2. Back up the database: `cp -R data data.backup`
3. Start the new code. The old link still redirects, and its stats show the same two clicks.
4. Restart once more. Nothing changes.

## Scenarios

With the server running on `http://127.0.0.1:3000`, send `POST /api/links`. See the [contract](./contracts/http-api.md).

| Request body | Expected |
|--------------|----------|
| `{"url":"https://example.com/a","slug":"spring-sale"}` | `201`, slug `spring-sale` |
| The same again | `200`, same link |
| `{"url":"https://example.com/b","slug":"spring-sale"}` | `409 SLUG_TAKEN` |
| `{"url":"https://example.com/a"}` | `201`, a new six-character slug |
| `{"url":"https://example.com/a","slug":"summer"}` | `201`, third link for the same URL |
| `{"url":"https://example.com/c","slug":"-bad"}` | `400 INVALID_SLUG` |
| `{"url":"https://example.com/c","slug":"Admin"}` | `400 INVALID_SLUG` |

Then open `/spring-sale`: it redirects, and only its click count rises. `/stats/spring-sale` shows the stats page. Submit the form at `/` with and without a slug.

---
name: Stats local expiry
overview: Show each link’s expiry on the HTML stats page in the visitor’s local time, including a “never expires” row for permanent links, while keeping the JSON API in UTC.
todos:
  - id: update-stats-spec
    content: "Update link-stats spec: HTML stats shows local expiry, or never-expires for permanent links; JSON stays UTC"
    status: completed
  - id: failing-web-ui-tests
    content: Add failing Vitest coverage for stats expiry markup, local conversion, never-expires copy, and invalid date fallback
    status: completed
  - id: render-local-expiry
    content: "Render #stats-expires on the stats page from data.expiresAt using the visitor local time"
    status: completed
  - id: verify-tests-and-browser
    content: Run npm test and typecheck; verify permanent and expiring stats pages in the browser
    status: completed
isProject: false
---

# Show stats expiry in local time

## Context

[`openspec/specs/link-stats/spec.md`](openspec/specs/link-stats/spec.md) requires JSON stats to return UTC `expiresAt` and an `expired` flag. The HTML stats page already fetches that JSON and shows an expired badge, but it never displays the expiry date.

[`public/index.html`](public/index.html) `loadStats()` is the only stats UI. The shorten form stays UTC, as specified in [`openspec/specs/link-create/spec.md`](openspec/specs/link-create/spec.md). The 7-day click table stays labeled UTC.

JSON `expiresAt` stays a UTC `Z` instant or `null`. Only the stats page converts it for display.

## Display

Add an expiry row on the stats card, after the original URL:

- `expiresAt === null`: show **Never expires**
- otherwise: parse the UTC instant and format it with the visitor’s locale and timezone via `Date#toLocaleString()` (date, time, and short timezone name)

Keep using `textContent`, matching the rest of the stats render. If parsing fails, show the raw UTC value rather than `Invalid Date`.

No new dependencies. No server or API changes.

## Spec and tests (TDD)

The current stats spec does not mention showing the date. Update [`openspec/specs/link-stats/spec.md`](openspec/specs/link-stats/spec.md) so the HTML stats page MUST show expiry in the visitor’s local time, and MUST say the link never expires when `expiresAt` is null. JSON stays UTC.

Follow the existing web UI test style in [`tests/integration/web-ui.test.ts`](tests/integration/web-ui.test.ts): write a failing Vitest case first, then change the page.

- Success: served HTML includes the expiry markup and converts `data.expiresAt` with `toLocaleString`.
- Permanent: markup/script includes the never-expires copy for a null expiry.
- Failing/edge: an unparsable expiry does not render `Invalid Date`.

Keep existing JSON tests that assert UTC `expiresAt`.

## Implementation

In [`public/index.html`](public/index.html):

- Add `#stats-expires` in `#stats-card`.
- In `loadStats()`, set that element from `data.expiresAt`.
- Add a short comment that the API value is UTC and the page formats it in local time.

Leave create-form UTC handling, redirect expiry, and the expired badge unchanged.

## Verify

- `npm test`
- `npm run typecheck`
- Browser: open a permanent stats page and an expiring stats page; confirm “Never expires” vs a local-time date, and that the expired badge still follows `data.expired`.

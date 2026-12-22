# link-stats Specification

## Purpose

Shows click statistics for a stored short link, including after that link has expired, and reports whether the link is expired.

## Requirements

### Requirement: Stats remain available for a stored link
The system MUST return stats for any stored slug, including an expired slug. Anyone who knows the slug MUST be able to view stats without signing in. Stats MUST include the original URL, short URL, stats URL, `createdAt`, all-time total clicks, and click counts for each of the last 7 UTC days, with `0` for days that had no clicks.

#### Scenario: Live link stats are returned
- **WHEN** a stored unexpired link with slug `AbC123` is requested with GET `/api/links/AbC123/stats`
- **THEN** the response is 200 with that link's URLs, `createdAt`, `totalClicks`, and `last7Days`

#### Scenario: Expired link stats are still returned
- **WHEN** a stored link with slug `AbC123` has expired and a client sends GET `/api/links/AbC123/stats`
- **THEN** the response is 200 with the stored original URL and click counts

#### Scenario: HTML stats page loads for an expired link
- **WHEN** a stored link with slug `AbC123` has expired and a visitor sends GET `/stats/AbC123`
- **THEN** the response is 200 with the HTML stats page

### Requirement: Stats report expiry state
JSON stats MUST include `expiresAt` and `expired`. `expiresAt` MUST be the stored UTC instant, or `null` when the link never expires. `expired` MUST be `true` when the link has an expiry and the current time is greater than or equal to that instant, and `false` otherwise.

#### Scenario: Permanent link is not expired
- **WHEN** a stored link with slug `AbC123` has no expiry and a client sends GET `/api/links/AbC123/stats`
- **THEN** the JSON includes `"expiresAt": null` and `"expired": false`

#### Scenario: Link is expired at the expiry instant
- **WHEN** a stored link with slug `AbC123` has `expiresAt` `2026-12-31T18:00:00.000Z` and stats are requested at that instant
- **THEN** the JSON includes `"expiresAt": "2026-12-31T18:00:00.000Z"` and `"expired": true`

#### Scenario: Link is not expired before the expiry instant
- **WHEN** a stored link with slug `AbC123` has `expiresAt` `2026-12-31T18:00:00.000Z` and stats are requested at `2026-12-31T17:59:59.999Z`
- **THEN** the JSON includes `"expired": false`

### Requirement: Stats page shows an expired badge
The HTML stats page MUST show an expired badge when the link is expired. The page MUST NOT show that badge when the link is unexpired or permanent.

#### Scenario: Expired stats page shows the badge
- **WHEN** a visitor opens `/stats/AbC123` for an expired stored link
- **THEN** the stats view shows an expired badge

#### Scenario: Live stats page has no expired badge
- **WHEN** a visitor opens `/stats/AbC123` for an unexpired stored link
- **THEN** the stats view does not show an expired badge

### Requirement: Stats page shows expiry in the visitor's local time
The HTML stats page MUST show the link's expiry. When `expiresAt` is a UTC instant, the page MUST display that instant in the visitor's local time. When `expiresAt` is `null`, the page MUST say the link never expires. JSON stats MUST still return `expiresAt` as the stored UTC instant, or `null`.

#### Scenario: Expiring stats page shows local time
- **WHEN** a visitor opens `/stats/AbC123` for a stored link with `expiresAt` `2026-12-31T18:00:00.000Z`
- **THEN** the stats view shows that expiry converted to the visitor's local time

#### Scenario: Permanent stats page says the link never expires
- **WHEN** a visitor opens `/stats/AbC123` for a stored link with no expiry
- **THEN** the stats view says the link never expires

### Requirement: Unknown or malformed stats slug keeps current errors
GET `/stats/:slug` and GET `/api/links/:slug/stats` for a malformed slug MUST return 400 with JSON `{ "code": "INVALID_SLUG", "message": "..." }`. An unknown or case-mismatched slug MUST return 404 with JSON `{ "code": "NOT_FOUND", "message": "..." }`.

#### Scenario: Unknown slug stats are not found
- **WHEN** no link exists for slug `NoSuch` and a client sends GET `/api/links/NoSuch/stats`
- **THEN** the response is 404 with JSON `{ "code": "NOT_FOUND", "message": "..." }`

#### Scenario: Malformed stats slug is invalid
- **WHEN** a client sends GET `/api/links/bad_1/stats`
- **THEN** the response is 400 with JSON `{ "code": "INVALID_SLUG", "message": "..." }`

### Requirement: Viewing stats does not count a click
Loading the HTML stats page or the JSON stats endpoint MUST NOT record a click, including for an expired link. Those requests MUST leave the stored original URL and click count unchanged.

#### Scenario: Expired stats view does not count a click
- **WHEN** a stored expired link with slug `AbC123` has 4 clicks and a visitor sends GET `/stats/AbC123`
- **THEN** that link's click count stays 4

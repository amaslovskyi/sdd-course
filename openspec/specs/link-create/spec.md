# link-create Specification

## Purpose

Lets anyone create a short link for a long URL, optionally with a chosen slug and an optional UTC expiry instant.

## Requirements

### Requirement: Anyone can create a short link without signing in
The system MUST let any visitor submit a valid `http` or `https` URL on the web form or `POST /api/links` and receive a short link. A missing or blank chosen slug MUST produce a generated six-character slug. An invalid URL MUST be rejected with JSON `{ "code", "message" }` and MUST store nothing.

#### Scenario: Visitor shortens a new URL
- **WHEN** a visitor submits `https://example.com/docs` with no slug and no expiry
- **THEN** the response is 201 with a six-character slug, the stored original URL, `shortUrl`, `statsUrl`, and `createdAt`

#### Scenario: Invalid URL is rejected
- **WHEN** a visitor submits `ftp://example.com/file`
- **THEN** the response is 400 with JSON `{ "code": "INVALID_URL", "message": "..." }` and no link is stored

### Requirement: Chosen slug format rules stay in force
The system MUST accept an optional chosen slug of 3 to 30 letters, digits, or dashes that does not start or end with a dash. A taken slug for a different URL MUST return 409. Reserved words MUST be refused. Slugs MUST stay case-sensitive and MUST NOT be reassigned.

#### Scenario: Chosen slug is created
- **WHEN** a visitor submits `https://example.com/spring` with slug `spring-sale`
- **THEN** the response is 201 with slug `spring-sale`

#### Scenario: Taken slug is refused
- **WHEN** slug `spring-sale` already points to `https://example.com/a` and a visitor submits `https://example.com/b` with slug `spring-sale`
- **THEN** the response is 409 with JSON `{ "code": "SLUG_TAKEN", "message": "This slug is already taken." }`

### Requirement: Optional expiry is an exact UTC instant
The system MUST accept an optional `expiresAt` on create. A provided value MUST be an ISO-8601 UTC instant ending in `Z`. The link MUST stop redirecting at that instant. An omitted, null, empty, or whitespace-only `expiresAt` MUST mean no expiry was requested. Existing links with no expiry MUST stay permanent.

#### Scenario: Future UTC expiry is stored
- **WHEN** the current time is `2026-12-22T12:00:00.000Z` and a visitor creates a link with `expiresAt` `2026-12-31T18:00:00.000Z`
- **THEN** the response is 201 and the stored expiry is `2026-12-31T18:00:00.000Z`

#### Scenario: Empty expiry means the link never expires
- **WHEN** a visitor creates a link with `expiresAt` omitted, `null`, `""`, or `"   "`
- **THEN** the link is stored with no expiry and does not expire

#### Scenario: Web form can set a UTC expiry
- **WHEN** a visitor loads `/`
- **THEN** the shorten form includes an optional UTC expiry field that is sent as `expiresAt`

### Requirement: Invalid or past expiry is rejected
The system MUST reject `expiresAt` that is not a string, is not a UTC instant ending in `Z`, or is not strictly later than the current time. The response MUST be HTTP 400 with JSON `{ "code": "INVALID_EXPIRY", "message": "..." }` and MUST store nothing. URL errors MUST be reported before expiry errors.

#### Scenario: Past expiry is rejected
- **WHEN** the current time is `2026-12-22T12:00:00.000Z` and a visitor submits `expiresAt` `2026-12-22T11:59:59.000Z`
- **THEN** the response is 400 with JSON `{ "code": "INVALID_EXPIRY", "message": "..." }` and no link is stored

#### Scenario: Expiry equal to now is rejected
- **WHEN** the current time is `2026-12-22T12:00:00.000Z` and a visitor submits `expiresAt` `2026-12-22T12:00:00.000Z`
- **THEN** the response is 400 with JSON `{ "code": "INVALID_EXPIRY", "message": "..." }`

#### Scenario: Non-UTC or malformed expiry is rejected
- **WHEN** a visitor submits `expiresAt` `2026-12-31T18:00:00+02:00`, `2026-12-31`, `tomorrow`, or `42`
- **THEN** each response is 400 with JSON `{ "code": "INVALID_EXPIRY", "message": "..." }`

### Requirement: Create response includes expiry
A successful create or reuse response MUST include `expiresAt`. The value MUST be the stored UTC instant, or `null` when the link never expires.

#### Scenario: Permanent link returns null expiry
- **WHEN** a visitor creates a link with no expiry
- **THEN** the JSON body includes `"expiresAt": null`

#### Scenario: Expiring link returns the stored instant
- **WHEN** a visitor creates a link with `expiresAt` `2026-12-31T18:00:00.000Z`
- **THEN** the JSON body includes `"expiresAt": "2026-12-31T18:00:00.000Z"`

### Requirement: A request with expiry always creates a new generated link
When no slug is chosen and the request includes a valid `expiresAt`, the system MUST create a new generated link with HTTP 201. The system MUST NOT reuse an existing link for that URL and MUST NOT change any existing link's expiry. A URL MAY have several generated links, including more than one that still redirects.

#### Scenario: Same URL with expiry creates a new slug
- **WHEN** `https://example.com/docs` already has a generated link with `expiresAt` `null` and a visitor submits that URL with no slug and `expiresAt` `2026-12-31T18:00:00.000Z`
- **THEN** the response is 201 with a new slug and `"expiresAt": "2026-12-31T18:00:00.000Z"`, and the original generated link is unchanged

#### Scenario: Second expiring generated link is allowed
- **WHEN** `https://example.com/docs` already has an unexpired generated link that expires at `2026-12-31T18:00:00.000Z` and a visitor submits that URL with no slug and `expiresAt` `2026-12-30T18:00:00.000Z`
- **THEN** the response is 201 with a new slug

### Requirement: A request with no expiry reuses only a never-expiring generated link
When no slug is chosen and the request has no expiry, the system MUST return an existing generated link for that URL with HTTP 200 only if that link has `expiresAt` `null`. If the URL has no never-expiring generated link, the system MUST create a new generated link that never expires. A URL MUST have at most one generated link with `expiresAt` `null`.

#### Scenario: Duplicate permanent URL returns the never-expiring generated link
- **WHEN** `https://example.com/docs` already has a generated link with `expiresAt` `null` and a visitor submits that URL with no slug and no expiry
- **THEN** the response is 200 with the same slug and `"expiresAt": null`

#### Scenario: Live expiring generated link is not reused
- **WHEN** `https://example.com/docs` has only a generated link that expires at `2026-12-31T18:00:00.000Z` and a visitor submits that URL with no slug and no expiry
- **THEN** the response is 201 with a new slug and `"expiresAt": null`

#### Scenario: Same URL after generated expiry gets a new permanent slug
- **WHEN** the only generated link for `https://example.com/docs` has expired and a visitor submits that URL with no slug and no expiry
- **THEN** the response is 201 with a new slug, and the expired slug still exists

### Requirement: Chosen slug reuse requires the same expiry
When a chosen slug already exists for the same URL, the system MUST return that existing link with HTTP 200 only if the requested expiry equals the stored expiry. A missing requested expiry equals a stored `expiresAt` of `null`. If the requested expiry differs, the system MUST return 409 with JSON `{ "code": "SLUG_TAKEN", "message": "This slug is already taken." }` and MUST NOT change the stored expiry. An expired chosen slug MUST remain stored.

#### Scenario: Same URL, slug, and no expiry returns the existing link
- **WHEN** chosen slug `spring-sale` for `https://example.com/spring` has `expiresAt` `null` and a visitor submits that URL and slug with no expiry
- **THEN** the response is 200 with slug `spring-sale` and `"expiresAt": null`

#### Scenario: Same URL, slug, and expiry returns the existing link
- **WHEN** chosen slug `spring-sale` for `https://example.com/spring` has `expiresAt` `2026-12-31T18:00:00.000Z` and a visitor submits that URL, slug, and the same `expiresAt`
- **THEN** the response is 200 with slug `spring-sale` and `"expiresAt": "2026-12-31T18:00:00.000Z"`

#### Scenario: Same URL and slug with a different expiry is refused
- **WHEN** chosen slug `spring-sale` for `https://example.com/spring` has `expiresAt` `null` and a visitor submits that URL and slug with `expiresAt` `2026-12-31T18:00:00.000Z`
- **THEN** the response is 409 with JSON `{ "code": "SLUG_TAKEN", "message": "This slug is already taken." }` and the stored expiry stays `null`

#### Scenario: No-date request does not reuse an expiring chosen slug
- **WHEN** chosen slug `spring-sale` for `https://example.com/spring` has `expiresAt` `2026-12-31T18:00:00.000Z` and a visitor submits that URL and slug with no expiry
- **THEN** the response is 409 with JSON `{ "code": "SLUG_TAKEN", "message": "This slug is already taken." }`

#### Scenario: Expired chosen slug cannot be taken by another URL
- **WHEN** chosen slug `spring-sale` has expired and a visitor submits `https://example.com/other` with slug `spring-sale`
- **THEN** the response is 409 with JSON `{ "code": "SLUG_TAKEN", "message": "This slug is already taken." }`

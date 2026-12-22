# link-redirect Specification

## Purpose

Sends a visitor who opens an existing short link to the stored original URL, and records a successful GET of that link as one click.

## Requirements

### Requirement: Successful GET redirects to the stored URL
The system MUST answer GET `/:slug` for an existing unexpired slug with HTTP 302, `Location` set to that link's stored original URL, `Cache-Control: no-store`, and an empty body. The `Location` value MUST be the stored URL exactly, including query string and fragment. Anyone who knows the slug MUST be able to open it without signing in. A slug with no expiry MUST be treated as unexpired.

#### Scenario: Visitor opens a generated short link
- **WHEN** a stored link with slug `AbC123` points to `https://example.com/target?x=1#frag` and a visitor sends GET `/AbC123`
- **THEN** the response is 302 with `Location: https://example.com/target?x=1#frag`, `Cache-Control: no-store`, and an empty body

#### Scenario: Visitor opens a chosen short link
- **WHEN** a stored link with chosen slug `spring-sale` points to `https://example.com/spring` and a visitor sends GET `/spring-sale`
- **THEN** the response is 302 with `Location: https://example.com/spring` and `Cache-Control: no-store`

#### Scenario: Query string on the short link does not change the destination
- **WHEN** a stored link with slug `AbC123` points to `https://example.com/target` and a visitor sends GET `/AbC123?utm=1`
- **THEN** the response is 302 with `Location: https://example.com/target`

#### Scenario: Link with a future expiry still redirects
- **WHEN** a stored link with slug `AbC123` expires at `2026-12-31T18:00:00.000Z` and a visitor sends GET `/AbC123` at `2026-12-31T17:59:59.999Z`
- **THEN** the response is 302 with `Location` set to that link's stored original URL

### Requirement: GET records one click for that slug
Each successful GET of an unexpired short link MUST add exactly one click to that slug on the current UTC calendar day. Clicks MUST be counted for automated clients as well as browsers. A click MUST apply only to the slug that was opened.

#### Scenario: Each GET counts one click
- **WHEN** a stored link with slug `AbC123` is opened twice with GET `/AbC123`
- **THEN** that link's click count increases by two

#### Scenario: Bot visits are counted
- **WHEN** a stored link with slug `AbC123` is opened with GET `/AbC123` and User-Agent `Googlebot/2.1 (+http://www.google.com/bot.html)`
- **THEN** the response is 302 and that link's click count increases by one

#### Scenario: Opening one of two links for the same URL counts only that slug
- **WHEN** slugs `spring-sale` and `aB3xY9` both point to the same URL and a visitor sends GET `/spring-sale`
- **THEN** the click count for `spring-sale` increases by one and the click count for `aB3xY9` stays unchanged

#### Scenario: Click is stored on the UTC day of the visit
- **WHEN** a visitor sends GET for a stored slug at `2026-12-21T23:59:59.000Z`
- **THEN** one click is recorded for that slug on UTC date `2026-12-21`

### Requirement: HEAD redirects without counting a click
The system MUST answer HEAD `/:slug` for an existing unexpired slug with the same 302 `Location` and `Cache-Control: no-store` headers as GET, an empty body, and MUST NOT record a click.

#### Scenario: Header-only check of a generated slug
- **WHEN** a stored link with slug `AbC123` points to `https://example.com/target` and a client sends HEAD `/AbC123`
- **THEN** the response is 302 with `Location: https://example.com/target`, `Cache-Control: no-store`, and an empty body, and that link's click count stays unchanged

#### Scenario: Header-only check of a chosen slug
- **WHEN** a stored link with chosen slug `spring-sale` is requested with HEAD `/spring-sale`
- **THEN** the response is 302 and that link's click count stays unchanged

### Requirement: Slug lookup is case-sensitive
The system MUST treat slugs as case-sensitive. A request whose slug differs from a stored slug only by letter case MUST be treated as not found and MUST NOT record a click.

#### Scenario: Wrong letter case does not redirect
- **WHEN** a stored link exists for slug `AbC123` and a visitor sends GET `/abc123`
- **THEN** the response is 404 with JSON `{ "code": "NOT_FOUND", "message": "Short link not found." }` and the stored link's click count stays unchanged

### Requirement: Unknown or malformed slug returns not found
The system MUST answer GET or HEAD of a single path segment that is not a stored slug, including a malformed slug, with HTTP 404 and MUST NOT record a click. A GET MUST return JSON `{ "code": "NOT_FOUND", "message": "Short link not found." }`. A malformed slug on this path MUST use the same 404 not-found response.

#### Scenario: Unknown slug
- **WHEN** no link exists for slug `NoSuch` and a visitor sends GET `/NoSuch`
- **THEN** the response is 404 with JSON `{ "code": "NOT_FOUND", "message": "Short link not found." }`

#### Scenario: Malformed slug
- **WHEN** a visitor sends GET `/bad_slug`, GET `/ab12`, GET `/-bad`, or GET `/bad-`
- **THEN** each response is 404 with JSON `{ "code": "NOT_FOUND", "message": "Short link not found." }`

#### Scenario: HEAD of an unknown slug
- **WHEN** no link exists for slug `NoSuch` and a client sends HEAD `/NoSuch`
- **THEN** the response is 404 with an empty body and no click is recorded

### Requirement: Only GET and HEAD of a single slug segment open a short link
The system MUST treat a short-link open as GET or HEAD of exactly one path segment. A trailing slash, an extra path segment, or another HTTP method on that path MUST NOT redirect and MUST NOT record a click. Those unmatched requests MUST return 404 with JSON `{ "code": "NOT_FOUND", "message": "Resource not found." }`.

#### Scenario: Trailing slash does not open the short link
- **WHEN** a stored link exists for slug `AbC123` and a visitor sends GET `/AbC123/`
- **THEN** the response is 404 with JSON `{ "code": "NOT_FOUND", "message": "Resource not found." }` and that link's click count stays unchanged

#### Scenario: Extra path segment does not open the short link
- **WHEN** a stored link exists for slug `AbC123` and a visitor sends GET `/AbC123/extra`
- **THEN** the response is 404 with JSON `{ "code": "NOT_FOUND", "message": "Resource not found." }` and that link's click count stays unchanged

#### Scenario: POST to a short-link path does not redirect
- **WHEN** a stored link exists for slug `AbC123` and a client sends POST `/AbC123`
- **THEN** the response is 404 with JSON `{ "code": "NOT_FOUND", "message": "Resource not found." }` and that link's click count stays unchanged

### Requirement: Viewing stats is not opening the short link
The system MUST NOT record a click when a visitor loads the HTML stats page or the JSON stats endpoint for a slug. Those requests MUST leave the stored original URL and click count unchanged.

#### Scenario: HTML stats page does not count a click
- **WHEN** a stored link exists for slug `AbC123` and a visitor sends GET `/stats/AbC123`
- **THEN** the stats page is returned and that link's click count stays unchanged

#### Scenario: JSON stats endpoint does not count a click
- **WHEN** a stored link exists for slug `AbC123` and a client sends GET `/api/links/AbC123/stats`
- **THEN** the stats JSON is returned and that link's click count stays unchanged

### Requirement: Expired slug returns gone
The system MUST treat a stored slug as expired when it has an expiry and the current time is greater than or equal to that UTC instant. GET or HEAD of an expired slug MUST return HTTP 410, MUST NOT redirect, and MUST NOT record a click. GET MUST return JSON `{ "code": "GONE", "message": "Short link has expired." }`. HEAD MUST return an empty body. The expired row MUST remain stored.

#### Scenario: GET of an expired generated slug
- **WHEN** a stored link with slug `AbC123` expired at `2026-12-31T18:00:00.000Z` and a visitor sends GET `/AbC123` at `2026-12-31T18:00:00.000Z`
- **THEN** the response is 410 with JSON `{ "code": "GONE", "message": "Short link has expired." }` and that link's click count stays unchanged

#### Scenario: GET of an expired chosen slug
- **WHEN** a stored link with chosen slug `spring-sale` has expired and a visitor sends GET `/spring-sale`
- **THEN** the response is 410 with JSON `{ "code": "GONE", "message": "Short link has expired." }`

#### Scenario: HEAD of an expired slug
- **WHEN** a stored link with slug `AbC123` has expired and a client sends HEAD `/AbC123`
- **THEN** the response is 410 with an empty body and no click is recorded

#### Scenario: Expired row is not treated as unknown
- **WHEN** a stored link with slug `AbC123` has expired and a visitor sends GET `/AbC123`
- **THEN** the response is 410, not 404, and the link remains stored

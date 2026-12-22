# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

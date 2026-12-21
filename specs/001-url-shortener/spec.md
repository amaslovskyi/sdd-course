# Feature Specification: LinkLite URL Shortener

**Feature Branch**: `001-url-shortener`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "LinkLite lets anyone turn a long URL into a short link and see how many times it was opened. A visitor pastes a URL and gets a short link with a six-character slug. Opening the short link redirects to the original and counts one click. The same URL submitted twice returns the existing short link. A stats page shows total clicks and the clicks for each of the last 7 days. Invalid URLs are rejected with a reason. No accounts, custom domains, custom slugs, QR codes or link expiry."

## Clarifications

### Session 2026-12-21

- Q: Should LinkLite provide both a minimal web interface (for pasting URLs and viewing the stats page) and JSON endpoints, or only a JSON API? → A: Both a minimal web UI (home form + HTML stats page) and JSON endpoints (for shorten, stats, and JSON errors).
- Q: When checking whether a URL was already shortened, how strictly should two URLs be matched as duplicates? → A: Standard URL normalization (trim whitespace, lowercase scheme/host, normalize default root slash; preserve path, query, and fragment).
- Q: Should LinkLite allow any syntactically valid `http` or `https` URL, or should it reject self-referential links (pointing to LinkLite itself) and private/localhost addresses? → A: Reject self-referential links (pointing to LinkLite's own host); allow all other valid `http://`/`https://` URLs.
- Q: Are six-character slugs case-sensitive? → A: Yes, slugs are case-sensitive.
- Q: Should clicks from automated bots be filtered out or counted? → A: Clicks from bots are counted for now.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shorten a Long URL (Priority: P1)

A visitor arrives at LinkLite without signing in, pastes a long web address, and submits it to receive a short link containing a unique six-character slug. If the visitor submits an invalid address, LinkLite rejects it and explains why. If the same valid address has already been shortened earlier, LinkLite returns the existing short link rather than creating a new one.

**Why this priority**: Turning a long URL into a short link is the foundational capability of LinkLite; without it, neither redirection nor click tracking can exist.

**Independent Test**: Can be fully tested by submitting valid URLs (new and duplicate) and invalid URLs, then verifying that valid URLs return a six-character short link, duplicates return the identical short link, and invalid inputs are rejected with a clear reason.

**Acceptance Scenarios**:

1. **Given** a visitor has a valid long web URL that has not been shortened before, **When** they submit the URL to LinkLite, **Then** the system creates and returns a short link with a unique six-character slug and a link to its stats page.
2. **Given** a valid long web URL was previously shortened to a specific six-character slug, **When** any visitor submits that same URL again, **Then** the system returns the exact same existing short link without creating a duplicate entry.
3. **Given** a visitor submits an invalid URL (such as an empty value, malformed text, missing host, or unsupported scheme like `javascript:` or `ftp:`), **When** the submission is processed, **Then** the system rejects the request and returns a clear, human-readable reason describing why the URL is invalid.

---

### User Story 2 - Open a Short Link and Record a Click (Priority: P1)

Anyone who has a LinkLite short link opens it in their browser. LinkLite immediately redirects the visitor to the original long URL and increments the click count for that short link by one. If someone opens a short link whose slug does not exist, LinkLite informs them that the link was not found.

**Why this priority**: Redirecting visitors to the destination and counting clicks is the core utility of a short link; combined with Story 1, it forms a complete usable product.

**Independent Test**: Can be fully tested by creating a short link, opening it one or more times, confirming each open redirects to the exact original URL, and confirming an unknown slug returns a clear not-found error.

**Acceptance Scenarios**:

1. **Given** an existing short link pointing to an original long URL, **When** a visitor opens the short link, **Then** the visitor is redirected to the exact original URL and the link's click count increases by one.
2. **Given** an existing short link has been opened once, **When** the same or another visitor opens the short link again, **Then** the visitor is redirected to the original URL and the click count increases by one for each open (redirection is not permanently cached in a way that skips click counting).
3. **Given** a slug that does not match any shortened link, **When** a visitor opens that short link, **Then** the system does not redirect and returns a clear not-found error explaining the short link does not exist.

---

### User Story 3 - View Short Link Click Statistics (Priority: P2)

Anyone with a short link can open its stats page without logging in to see how many times the link has been opened in total, as well as the number of clicks recorded on each of the last 7 calendar days.

**Why this priority**: Viewing click counts and recent 7-day trends delivers the analytics value described by the user while remaining independent of the core shorten-and-redirect loop.

**Independent Test**: Can be fully tested by opening a short link across multiple times/days (or with zero clicks), visiting its stats page, and verifying the total click count and all 7 daily buckets match recorded clicks, plus verifying an unknown slug returns a not-found error.

**Acceptance Scenarios**:

1. **Given** a newly created short link with zero clicks, **When** a visitor opens its stats page, **Then** the page displays the short link, the original URL, a total click count of `0`, and `0` clicks for each of the last 7 calendar days.
2. **Given** an existing short link that has been opened several times across recent days, **When** a visitor opens its stats page, **Then** the page displays the accurate all-time total click count and the exact click count for each individual day across the last 7 calendar days (today and the 6 preceding days).
3. **Given** a short link that received clicks more than 7 days ago as well as within the last 7 days, **When** a visitor opens its stats page, **Then** older clicks are included in the total click count while the 7-day breakdown shows only clicks for each of the last 7 days.
4. **Given** a slug that does not exist, **When** a visitor requests its stats page, **Then** the system returns a clear not-found error explaining the short link does not exist.

---

### Edge Cases

- **Empty or whitespace-only input**: Submitting an empty string or only spaces is rejected with a clear validation reason.
- **Leading/trailing whitespace around a valid URL**: Surrounding whitespace is trimmed before validation and duplicate comparison so accidental spaces do not fail validation or create duplicate links.
- **Unsupported or unsafe URL schemes**: Schemes other than `http` and `https` (such as `javascript:`, `data:`, `file:`, `ftp:`, or `mailto:`) are rejected with a clear reason.
- **Self-referential URLs**: Submitting a URL pointing to LinkLite's configured base host (never derived from incoming request headers) is rejected with a clear reason to prevent redirect loops; all other syntactically valid `http://` and `https://` URLs are allowed.
- **Malformed, overly long, or oversized submissions**: Strings missing a valid host, URLs exceeding 2,048 characters, or oversized submission payloads are rejected with a clear reason.
- **Header-only link checks (HEAD requests)**: Checking a short link without fetching a response body redirects to the original URL just like a normal open, without incrementing the click count.
- **Network failure on the web page**: If a visitor's browser cannot reach LinkLite while submitting a URL or loading stats, the web page displays a clear network error message.
- **Concurrent duplicate submissions**: If the same URL is submitted twice simultaneously, the system returns one consistent short link without creating duplicate records.
- **Slug collision**: If a randomly generated six-character slug already exists, the system generates another slug until a unique one is found.
- **Malformed slug lookups**: Opening or requesting stats for a slug that is not six URL-safe characters or does not exist returns a clear not-found or invalid-input error without exposing internal details.
- **Zero-click days in the 7-day window**: Days within the last 7 calendar days that had no clicks still appear in the breakdown with a count of `0`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow any visitor, without creating an account or signing in, to submit a long URL via either a minimal web form or a programmatic endpoint and receive a short link containing a unique six-character slug.
- **FR-002**: System MUST generate case-sensitive six-character slugs using URL-safe alphanumeric characters (`a-z`, `A-Z`, `0-9`), treating differing letter cases as distinct slugs, and guarantee uniqueness across all stored links.
- **FR-003**: System MUST validate every submitted URL before creating or returning a short link, accepting only well-formed `http://` and `https://` URLs with a valid host and a maximum length of 2,048 characters, while rejecting self-referential URLs that point to LinkLite's configured base host.
- **FR-004**: System MUST reject any invalid URL submission and return a clear, specific reason explaining why the input was rejected.
- **FR-005**: System MUST deduplicate submitted URLs using standard URL normalization (trimming surrounding whitespace, lowercasing scheme and host, and normalizing the default root trailing slash while preserving path, query string, and fragment) so that submitting an equivalent URL returns the existing short link rather than creating a new slug.
- **FR-006**: System MUST redirect any visitor who opens a valid short link to the exact original long URL.
- **FR-007**: System MUST count exactly one click, on the day it happened, each time a valid short link is opened via a standard visit, including opens from automated bots (no bot filtering); header-only checks (`HEAD`) MUST redirect without counting a click.
- **FR-008**: System MUST provide both a public web stats page and a programmatic stats endpoint for any existing short link showing the original URL, the short link, the all-time total click count, and the click count for each of the last 7 calendar days (including `0` for days with no clicks).
- **FR-009**: System MUST return a clear not-found error when a visitor opens a short link or requests a stats page for a slug that does not exist.
- **FR-010**: System MUST persist shortened links and click records indefinitely with no automatic expiration.
- **FR-011**: System MUST NOT include user accounts, authentication, custom domains, custom slugs, QR code generation, or link expiration.

### Key Entities

- **Short Link**: Represents a shortened web address. Key attributes: unique six-character slug, original long URL, and creation timestamp.
- **Daily Clicks**: The number of times a short link was opened on one day. Key attributes: the Short Link, the day, and the count.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor can paste a valid URL and receive a working six-character short link in under 2 seconds on 99% of submissions.
- **SC-002**: 100% of duplicate submissions for the same URL return the previously created short link with zero duplicate slugs generated.
- **SC-003**: 100% of invalid URL submissions (empty, malformed, overly long, or non-`http`/`https` schemes) are rejected with an understandable reason and zero invalid links stored.
- **SC-004**: Opening a valid short link redirects the visitor to the original destination in under 1 second and reflects the incremented click count on the stats page immediately afterward.
- **SC-005**: The stats page accurately reports the all-time total click count and all 7 individual daily click counts for the last 7 calendar days with 100% accuracy against recorded opens.

## Assumptions

- **Allowed URL schemes**: Only `http://` and `https://` URLs with a valid host are considered valid web URLs; all other schemes are rejected for safety and clarity.
- **Duplicate matching**: Submitted URLs are compared after standard URL normalization (trimming surrounding whitespace, lowercasing scheme and host, and normalizing the default root trailing slash) while preserving paths, query parameters, and fragments.
- **7-day window definition**: "Each of the last 7 days" refers to the 7 consecutive UTC calendar days ending on the current date (today plus the previous 6 days), ordered chronologically, with `0` displayed for days with no clicks.
- **Redirect caching behavior**: Redirects are issued in a way that avoids permanent browser caching so repeated visits continue to be counted accurately.
- **Public access**: Because there are no user accounts, anyone who knows a short link's slug can open it and view its stats page.
- **Explicit scope exclusions**: Accounts, custom domains, custom slugs, QR codes, and link expiry are explicitly out of scope.

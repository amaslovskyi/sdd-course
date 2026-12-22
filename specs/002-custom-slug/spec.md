# Feature Specification: Custom Slugs

**Feature Branch**: `002-custom-slug`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Let users optionally choose their own custom slug when they create a short link. If they leave it empty, LinkLite generates one as it does today."

**Amends**: [001-url-shortener](../001-url-shortener/spec.md). This feature lifts the "no custom slugs" exclusion (FR-011 and Assumptions), widens the six-character slug rule to cover chosen slugs, and replaces "one short link per URL" (FR-005, SC-002): a URL can now have several. All other behavior from 001 stays in force.

## Clarifications

### Session 2026-12-22

- Q: What may a chosen slug look like? → A: 3 to 30 letters, digits or dashes, not starting or ending with a dash.
- Q: What happens when a URL that already has a short link is submitted with a different slug? → A: A second link is created with the chosen slug, and the old one keeps working.
- Q: How is a taken slug reported? → A: With a 409 (conflict) error.
- Q: Which words are visitors blocked from choosing as a slug? → A: `api`, `stats`, `admin`, `health`, `login`, `static` and `assets`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose a Slug for a New Short Link (Priority: P1)

A visitor pastes a long web address, types the slug they want into an optional field, and receives a short link that uses exactly that slug. The link redirects, counts clicks and has a stats page like any other short link.

**Why this priority**: This is the feature itself: a readable, memorable short link.

**Independent Test**: Submit a new URL with an unused slug, open the returned short link, and view its stats page.

**Acceptance Scenarios**:

1. **Given** a URL not shortened before and an unused, acceptable slug, **When** the visitor submits both, **Then** LinkLite creates a short link with exactly that slug and returns it with its stats page link.
2. **Given** a short link with a chosen slug, **When** a visitor opens it, **Then** they are redirected to the original URL and one click is counted.
3. **Given** a short link with a chosen slug, **When** a visitor opens its stats page, **Then** it shows the same information as for a generated slug.
4. **Given** a URL that already has a short link, **When** it is submitted with a different unused slug, **Then** LinkLite creates a second link with that slug, and the old link keeps working.
5. **Given** a URL with two short links, **When** one of them is opened, **Then** only that link's click count increases.

---

### User Story 2 - Leave the Slug Empty (Priority: P1)

A visitor submits a URL without a slug and gets a generated six-character slug, as today.

**Why this priority**: The field is optional; existing users and programmatic callers must not be affected.

**Independent Test**: Submit URLs with the slug omitted, empty and blank, and compare the results with current behavior.

**Acceptance Scenarios**:

1. **Given** a URL not shortened before, **When** it is submitted with no slug, **Then** LinkLite generates a six-character slug.
2. **Given** a URL not shortened before, **When** it is submitted with an empty or whitespace-only slug, **Then** it is treated as no slug.
3. **Given** a URL with a generated link, **When** it is submitted with no slug, **Then** LinkLite returns that generated link, even if the URL also has chosen ones.
4. **Given** a URL with only chosen links, **When** it is submitted with no slug, **Then** LinkLite creates a generated link.

---

### User Story 3 - Understand Why a Slug Was Refused (Priority: P2)

A visitor whose chosen slug cannot be used is told why, so they can pick another.

**Why this priority**: Without a clear reason the visitor cannot recover, but the main flow works without it.

**Independent Test**: Submit a slug that is taken, one that is reserved and one that is badly formed, and check each message.

**Acceptance Scenarios**:

1. **Given** a slug already used for a different URL, **When** a visitor submits it, **Then** LinkLite returns a 409 error saying it is taken, creates nothing and leaves the existing link unchanged.
2. **Given** a slug that breaks the format rules, **When** it is submitted, **Then** LinkLite rejects it and states the allowed format.
3. **Given** a reserved word, **When** it is submitted as a slug, **Then** LinkLite says it is not available.

### Edge Cases

- **Surrounding whitespace**: Trimmed from the chosen slug before any check.
- **Same URL and same slug again**: Returns the existing short link; it is not reported as taken.
- **Simultaneous requests for one slug**: Exactly one succeeds for differing URLs; the others are told the slug is taken.
- **Generated slug matches a chosen one**: LinkLite generates another; the chosen link is never overwritten.
- **Invalid URL with a valid slug**: The submission is rejected and the slug stays free.
- **Slug that is not text** (number, list, object): Rejected as badly formed.
- **Case differences**: `Sale` and `sale` are different slugs.
- **Reserved word as part of a slug**: `api-docs` and `my-stats` are allowed.
- **Generated slug is a reserved word** (six letters, such as `assets` or `health`): LinkLite generates another.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to supply an optional slug when creating a short link, in both the web form and the programmatic endpoint.
- **FR-002**: When the slug is omitted, empty or whitespace-only, System MUST behave as it does today, including generating a six-character slug.
- **FR-003**: System MUST trim surrounding whitespace from a chosen slug and accept it only if it is 3 to 30 characters of letters (`a-z`, `A-Z`), digits or dashes (`-`), and does not start or end with a dash.
- **FR-004**: System MUST refuse exactly these reserved words as chosen slugs, in any letter case: `api`, `stats`, `admin`, `health`, `login`, `static`, `assets`. Longer slugs that merely contain one (such as `api-docs`) are allowed.
- **FR-005**: System MUST treat slugs as case-sensitive, MUST never reassign or overwrite an existing slug, and MUST never generate a reserved word as a slug.
- **FR-006**: System MUST NOT substitute a different slug when a chosen one cannot be used; it MUST reject the submission and store nothing.
- **FR-007**: When the URL already has a short link and the user chooses a different unused slug, System MUST create an additional link with that slug, leaving existing links and their stats unchanged.
- **FR-008**: When the same URL and slug are submitted again, System MUST return the existing short link.
- **FR-009**: Every slug refusal MUST carry a machine-readable code and a human-readable message. A taken slug MUST return status 409; a badly formed or reserved slug MUST be reported as invalid input, distinct from "taken".
- **FR-010**: Short links with chosen slugs MUST redirect, count clicks and provide stats exactly as generated ones do.
- **FR-011**: Short links created before this feature MUST keep working unchanged.
- **FR-012**: A submission with no slug MUST return the URL's generated link, creating one if the URL has only chosen links.

### Key Entities

- **Short Link**: As in 001, except that its slug is either generated or chosen by the visitor. It remains unique and permanent. A URL has at most one generated link and any number of chosen ones.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor can create a short link with a chosen slug in a single submission.
- **SC-002**: 100% of successful submissions with a chosen slug return exactly that slug.
- **SC-003**: 100% of refused slugs produce a reason and create or change no link.
- **SC-004**: 100% of short links created before this feature still redirect and report the same stats.

## Assumptions

- Anyone may choose a slug, first come first served; there are no accounts or ownership.
- A chosen slug cannot be edited, released or deleted, matching the no-expiry rule.
- Offensive-word filtering, abuse or squatting protection, and suggesting alternative slugs are out of scope.

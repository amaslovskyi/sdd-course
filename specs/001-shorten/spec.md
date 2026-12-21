# Spec: Shorten a link

## Summary

LinkLite lets anyone turn a long URL into a short link and see how many times it was opened.

It is for people sharing links in chats and slides, who want something simpler than a marketing tool.

## Users and stories

- As a visitor, I want to paste a long URL and get a short link, so that I can share it easily.
- As a visitor, I want the short link to redirect to the original, so that people reach the right page.
- As the link's creator, I want to see how many times it was opened, so that I know if anyone used it.

## Acceptance criteria (EARS)

### Shorten
- WHEN a visitor submits a valid URL, THE SYSTEM SHALL return a short link with a six-character slug.
- IF the URL is not a valid http or https address, THEN THE SYSTEM SHALL reject it with a 400 error and a reason.
- IF the URL is longer than 2,048 characters, THEN THE SYSTEM SHALL reject it with a 400 error and a reason.
- WHEN the same URL is submitted twice, THE SYSTEM SHALL return the existing short link.

### Open
- WHEN someone opens a short link, THE SYSTEM SHALL redirect to the original URL and count one click.
- IF the slug does not exist, THEN THE SYSTEM SHALL return 404.
- THE SYSTEM SHALL treat slugs as case-sensitive, so aB3xYz and ab3xyz are different links.

### Stats
- WHEN the creator opens the stats page, THE SYSTEM SHALL show the total clicks and the clicks for each of the last 7 days.

## Out of scope

- User accounts
- Custom domains
- Custom slugs
- QR codes
- Link expiry (added later with OpenSpec)

## Open questions

- Should stats count bots?
- How long do we keep click data?

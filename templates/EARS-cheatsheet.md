# EARS cheat sheet

EARS = Easy Approach to Requirements Syntax (Alistair Mavin et al., Rolls-Royce). Each line → one test.

| Pattern | Template | Example (LinkLite) |
|---|---|---|
| Ubiquitous | THE SYSTEM SHALL `<response>` | The system shall store each link's creation time. |
| Event-driven | WHEN `<trigger>`, THE SYSTEM SHALL `<response>` | When a visitor submits a valid URL, the system shall return a short link with a 6-character slug. |
| State-driven | WHILE `<state>`, THE SYSTEM SHALL `<response>` | While a link is expired, the system shall return 410 Gone. |
| Unwanted behavior | IF `<condition>`, THEN THE SYSTEM SHALL `<response>` | If the URL is not a valid http(s) address, then the system shall reject it with 400 and a reason. |
| Optional feature | WHERE `<feature is enabled>`, THE SYSTEM SHALL `<response>` | Where stats are enabled, the system shall count each redirect. |

## Checks
- Can you write the test? If not, the line is too vague.
- One behavior per line. Split "and".
- No technology in the line (no "in Postgres", no "via Redis").
- Numbers instead of adjectives: "within 200 ms", not "fast".

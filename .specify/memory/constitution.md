# LinkLite constitution

## Principles
- Simple over clever. The smallest change that satisfies the spec.

## Tech stack
- TypeScript in strict mode, Node, SQLite. Tests with Vitest.

## Code rules
- Errors return JSON: `{ "code": "...", "message": "..." }`.
- No new dependencies without a reason in the plan.

## Testing
- Tests first: every task starts with a failing test.
- Every endpoint has at least one failing-case test.

## Security
- Every endpoint validates its input.
- Secrets only from environment variables. Never in code or logs.

# Project constitution

> Loaded by the agent in every session. Keep it under one page. Every rule must be checkable.
> Spec Kit: `.specify/memory/constitution.md` · everything else: point `AGENTS.md` (and Grok Build / Claude Code / Antigravity rules) to this file.

## Principles
- Simple over clever. Smallest change that satisfies the spec.
- …

## Tech stack
- Language/runtime: … (version)
- Framework: …
- Database: …
- Tests: …

## Code rules
- Folder structure: …
- Errors: return JSON `{ "code": "...", "message": "..." }`.
- No new dependency without a reason written in the plan.

## Testing
- Tests first: every task starts with a failing test.
- Every endpoint has at least one failing-case test.

## Security
- Validate every input at the boundary.
- Secrets only from environment variables. Never in code or logs.

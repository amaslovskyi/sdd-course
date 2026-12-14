# AGENTS.md

Follow the project constitution in `.specify/memory/constitution.md` (or `docs/constitution.md`). Summary of the most important rules:

1. Read the spec for the feature you're working on before writing code (`specs/` or `openspec/`).
2. Tests first. Every task starts with a failing test.
3. Validate every input. Errors are JSON `{ code, message }`.
4. No new dependencies without a reason in the plan.
5. Never put secrets in code or logs.
6. If the spec is unclear, ask. Don't guess.

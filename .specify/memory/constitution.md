<!--
Sync Impact Report:
- Version change: unratified template -> 1.0.0 (initial ratification)
- Modified principles:
  - [PRINCIPLE_1_NAME] -> I. Test-First with Vitest (NON-NEGOTIABLE)
  - [PRINCIPLE_2_NAME] -> II. Validate Every Input
  - [PRINCIPLE_3_NAME] -> III. Consistent JSON Error Contract
  - [PRINCIPLE_4_NAME] -> IV. Dependency Discipline
  - [PRINCIPLE_5_NAME] -> V. Zero Secrets in Code or Logs
  - Added: VI. Simple Over Clever
- Added sections:
  - Technology Stack & Constraints
  - Development Workflow & Quality Gates
  - Governance (populated)
- Removed sections: None
- Follow-up TODOs: None
-->

# LinkLite Constitution

## Core Principles

### I. Test-First with Vitest (NON-NEGOTIABLE)
Every implementation task MUST begin with a failing Vitest test before any production code is
written, strictly following the Red-Green-Refactor cycle. Every HTTP endpoint MUST include at least
one test covering a failing or error case in addition to its success path.

**Rationale**: Starting with failing tests guarantees requirements are verifiable, ensures error
paths are exercised from day one, and prevents regressions as the codebase evolves.

### II. Validate Every Input
Every external input — including request bodies, query parameters, path parameters, headers, and
environment variables — MUST be validated at the system boundary before business logic executes.
Invalid inputs MUST be rejected immediately with a structured error response.

**Rationale**: Explicit boundary validation eliminates malformed data, reduces injection risks, and
keeps internal domain logic free of defensive boilerplate.

### III. Consistent JSON Error Contract
Every error response MUST return a JSON body containing at minimum a machine-readable `code` and a
human-readable `message` (for example, `{"code": "INVALID_INPUT", "message": "..."}`), paired with
an appropriate HTTP status code. Unhandled exceptions MUST be caught and mapped to this contract
without exposing stack traces or internal implementation details.

**Rationale**: A uniform error schema makes client handling predictable and prevents accidental
information disclosure.

### IV. Dependency Discipline
No new runtime or development dependency MUST be added without an explicit reason documented and
approved in the feature plan (`plan.md`). Standard Node.js APIs and existing stack capabilities
MUST be preferred over third-party packages.

**Rationale**: Keeping the dependency tree minimal lowers supply-chain risk, reduces maintenance
burden, and avoids unnecessary complexity.

### V. Zero Secrets in Code or Logs
Secrets, credentials, API keys, tokens, and sensitive user data MUST NEVER be hardcoded in source
files, committed to version control, or emitted in logs or error responses. All secrets MUST be
provided at runtime through environment configuration.

**Rationale**: Strict secret hygiene prevents accidental credential leaks across repositories, CI
output, and log storage.

### VI. Simple Over Clever
Implementations MUST favor simple, clear, modular code over clever abstractions, metaprogramming,
or premature optimization. Any non-obvious complexity MUST be explicitly justified in the plan.

**Rationale**: Straightforward code is faster to review, easier to test, and safer to change.

## Technology Stack & Constraints

- **Language**: TypeScript with `strict: true` enabled in `tsconfig.json`. Type safety MUST NOT be
  weakened with implicit `any` or unjustified type assertions.
- **Runtime**: Node.js.
- **Database**: SQLite as the persistent data store; schema definitions and changes MUST be
  explicit and reproducible.
- **Test Runner**: Vitest for all unit and integration tests.

## Development Workflow & Quality Gates

- **Red-Green-Refactor**: Every task starts by writing a failing Vitest test, confirming it fails,
  implementing the minimal passing code, and refactoring with tests green.
- **Endpoint Error Coverage**: No endpoint task is complete without at least one failing-case test
  verifying both the HTTP status code and the JSON `{ code, message }` error payload.
- **Plan Gate for Dependencies**: Any proposed dependency MUST appear in `plan.md` with a clear
  justification before installation.
- **Review Checklist**: Every review MUST verify strict TypeScript typing, boundary input
  validation, JSON error contract compliance, absence of secrets in code or logs, and code
  simplicity.

## Governance

This constitution supersedes all other development practices in the LinkLite repository.

- **Amendments**: Changes MUST be documented in `.specify/memory/constitution.md` with clear
  rationale and, for backward-incompatible changes, a migration plan for existing code.
- **Versioning Policy**: Semantic versioning (`MAJOR.MINOR.PATCH`):
  - `MAJOR`: Backward-incompatible governance changes, principle removals, or redefinitions.
  - `MINOR`: New principles or sections added, or materially expanded guidance.
  - `PATCH`: Clarifications, wording refinements, or typo fixes.
- **Compliance Review**: All feature plans, task lists, and code reviews MUST verify compliance
  with this constitution before work is accepted.

**Version**: 1.0.0 | **Ratified**: 2026-12-21 | **Last Amended**: 2026-12-21

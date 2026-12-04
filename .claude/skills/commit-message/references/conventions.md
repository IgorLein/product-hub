# Commit Message Conventions

## Format

<type>(<scope>): <description>

## Commit Types

- feat: introduce new functionality.
- fix: fix a bug.
- refactor: restructure code without changing behavior.
- docs: documentation changes.
- test: add or update tests.
- chore: maintenance and development tooling.
- perf: performance improvements.
- build: build system or dependency changes.
- ci: continuous integration changes.

## Preferred Project Scopes

- catalog
- user-activity
- gateway
- claude
- infra

## Rules

- Write commit messages in English.
- Use the imperative mood.
- Do not end the subject with a period.
- Prefer subjects under 72 characters.
- Describe the purpose rather than the implementation details.
- Keep logically unrelated changes in separate commits.

## Examples

Good:

- feat(catalog): add product pagination
- fix(user-activity): prevent duplicate favorites
- perf(catalog): optimize product filtering
- chore(claude): add architecture review skill
- docs: document service boundaries

Bad:

- updated files
- some fixes
- changes
- fixed stuff
- updated product.service.ts
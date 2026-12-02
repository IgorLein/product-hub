---
name: commit-message
description: Generate a Conventional Commit message based on current Git changes.
disable-model-invocation: true
allowed-tools:
  - Bash(git status *)
  - Bash(git diff *)
  - Bash(git log *)
---

# Generate Commit Message

## Arguments

Requested mode: $ARGUMENTS

Supported modes:

- `staged`: analyze staged changes only.
- `unstaged`: analyze unstaged changes, including untracked files.
- `all`: analyze staged, unstaged, and untracked changes.

If no argument is provided, prioritize staged changes.
If nothing is staged, analyze unstaged and untracked changes.

If an unsupported argument is provided, report the supported modes
and stop.

## Workflow

1. Determine the requested mode.
2. Run `git status --short`.
3. Inspect the relevant changes using `git diff --cached`
   and/or `git diff`, depending on the mode.
4. When the selected mode includes untracked files, inspect
   their relevant contents, respecting project safety rules.
5. Analyze the purpose of the changes.
6. Generate a concise Conventional Commit message in English.

## Rules

- Use an appropriate commit type:
  feat, fix, refactor, docs, test, chore, perf, build, ci.
- Use a scope when appropriate.
- Describe the purpose of the changes, not just modified files.
- Keep the subject concise.
- If there are unrelated changes, recommend separate commits.
- If there are no changes, report that explicitly.
- Do not invent changes.
- Do not stage files, create commits, or push changes.

## Output

Provide the suggested commit message and a brief explanation.
Clearly indicate whether it is based on staged or unstaged changes.
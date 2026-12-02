---
name: commit-message
description: Generate a Conventional Commit message based on current Git changes.
disable-model-invocation: true
---

# Generate Commit Message

## Workflow

1. Run `git status --short`.
2. Run `git diff --cached`.
3. If there are no staged changes, inspect `git diff`.
4. Analyze the purpose of the changes.
5. Generate a concise Conventional Commit message in English.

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
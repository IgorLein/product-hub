---
name: commit-message
description: Generate Conventional Commit messages based on current Git changes.
  Use when the user asks to generate, suggest, prepare, or write
  a commit message, or summarize Git changes for a commit.
  Never create commits or stage files.
allowed-tools:
  - Bash(git status *)
  - Bash(git diff *)
  - Bash(git log *)
  - Bash(bash .claude/skills/commit-message/scripts/git-context.sh)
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

## Current Git Context

!`bash .claude/skills/commit-message/scripts/git-context.sh`

## Workflow

1. Determine the requested mode.
2. Analyze the provided Git context.
3. Inspect the relevant detailed changes using `git diff --cached`
   and/or `git diff`, depending on the mode.
4. When the selected mode includes untracked files, inspect
   their relevant contents, respecting project safety rules.
5. Analyze the purpose of the changes.
6. Generate a concise Conventional Commit message in English.

## Rules

- Follow the commit message conventions defined in
  [references/conventions.md](references/conventions.md).
- Read the conventions file before generating a commit message.
- If there are no changes in the selected mode, report that explicitly.
- Do not invent changes.
- Do not stage files, create commits, or push changes.

## Output

Provide the suggested commit message and a brief explanation.
Clearly indicate whether it is based on staged or unstaged changes.
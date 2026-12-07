---
name: code-review
description: Perform a structured code review of specified files or directories.
disable-model-invocation: true
argument-hint: "[file or directory]"
context: fork
agent: code-reviewer
---

# Code Review

## Review Scope

Requested scope: $ARGUMENTS

If no scope is provided, report that a file or directory
must be specified and stop.

## Workflow

1. Identify the files within the requested scope.
2. Understand the purpose of the implementation.
3. Consult relevant project documentation.
4. Inspect related dependencies and API contracts
   when necessary.
5. Perform the review according to your review criteria.
6. Return a structured review report.

## Rules

- Do not modify any files.
- Do not implement fixes.
- Distinguish confirmed defects from potential risks.
- Report review limitations explicitly.
- Prioritize findings by severity.
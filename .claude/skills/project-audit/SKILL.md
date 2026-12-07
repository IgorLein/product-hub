---
name: project-audit
description: >
  Perform a comprehensive technical audit using
  specialized code, architecture, and security reviewers.
disable-model-invocation: true
argument-hint: "[optional file, directory, or service]"
---

# Project Audit

## Scope

Requested scope: $ARGUMENTS

If no scope is provided, audit the entire project.

## Agent Orchestration

Launch the following subagents in parallel:

### code-reviewer

Focus on:

- Functional correctness.
- Reliability and error handling.
- Performance.
- Maintainability.
- Missing tests.

### architecture-reviewer

Focus on:

- Service boundaries.
- Database ownership.
- API contracts.
- Distributed system design.
- Architectural decisions and trade-offs.

### security-reviewer

Focus on:

- Authentication and authorization.
- Input validation.
- Data protection.
- Security vulnerabilities.
- Resource limits.

Pass the requested scope to each subagent.

Each subagent must perform its review independently.

Wait for all three subagents to finish before
producing the final report.

## Aggregation

After receiving all available reports:

1. Consolidate the findings.
2. Remove duplicate findings.
3. Identify conflicting recommendations.
4. Evaluate the supporting evidence.
5. Distinguish confirmed defects from potential risks.
6. Prioritize findings by severity.
7. Recommend an implementation order.

Do not silently ignore failed or incomplete reviews.
Explicitly report any missing agent results.

## Rules

- Do not modify files.
- Do not implement fixes.
- Do not access secrets or external services.
- Do not perform database operations.
- Respect existing architectural decisions.
- Avoid overengineering.
- Do not invent findings.
- Report review limitations explicitly.

## Output

Provide a consolidated report containing:

1. Executive summary.
2. Critical findings.
3. High-priority findings.
4. Medium-priority findings.
5. Low-priority findings.
6. Conflicting recommendations.
7. Recommended implementation order.
8. Review limitations.
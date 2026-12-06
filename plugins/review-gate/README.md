# review-gate

Review skills for a spec-driven workflow.

| Skill | Purpose |
|---|---|
| `review-rules` | Reusable reviewer rule set: acceptance-criteria traceability, hard rules, code and architecture judgment, severities (Must / Should / Consider) and a report format with a verdict. Not user-invocable; preload it in a reviewer agent. |
| `security` | Security review and secure coding for a Laravel + ClickHouse backend and Vue SPA, based on OWASP Top 10:2025. Includes `checklists.md`, `examples.md` (unsafe/safe pairs) and `references.md`. |

## Install

```
/plugin install review-gate@ai-demo-marketplace
```

## Project-specific rules

Nothing about your product is hard-coded. `review-rules` tells the reviewer to load the project's hard rules
(numbers contract, visibility rules, architecture layers, owned paths) from the project's `AGENTS.md`.
The `security` skill's multi-tenant rules (internal-only metrics never reach external roles, tenant scope comes
from the server-side actor, role switchers are demo-only) are defaults; `AGENTS.md` names the real roles and
metrics.

## Requirements

No dependencies. The `security` skill assumes Laravel 12 / PHP 8.4, ClickHouse and Vue 2.7 but the confidence-based
review method and most checklists apply to other stacks.

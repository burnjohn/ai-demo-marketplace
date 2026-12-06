---
name: review-rules
description: "What a code reviewer checks and how it reports: acceptance-criteria traceability (plan verification), the project's hard rules loaded from its AGENTS.md, code and architecture judgment, finding severities Must / Should / Consider and the report format. Preload it in a reviewer agent; also useful for a person reviewing a PR."
user-invocable: false
---

# Review rules

One review replaces three: **did we build what the spec asked** (plan verification), **is the code
safe and correct** (code review), **does it sit where the architecture says** (architecture review).
Style, formatting and types are not reviewed: the project's verify script or CI already checked them.

Project-specific rules are not hard-coded here. Load them from the project's AGENTS.md (and the docs it
links) before reviewing: the numbers contract, access and visibility rules, forbidden patterns, architecture
layers, ownership of paths. If AGENTS.md declares none, review sections 1 and 3 only.

## 1. Acceptance criteria

For every AC of the spec: `done` / `partial` / `missing`, with evidence: a test name or `file:line`, or for
a screen AC a `pass` row of the plan's UI-check file (default `docs/plans/<plan>.ui-check.md`). A claim without
evidence is `missing`. Read the test, not only its name: a test that would pass without the feature proves
nothing. An AC without a test or a UI check row is at least a Should. Do not ask for end-to-end tests if the
project declares it has none by design.

## 2. Hard rules (each break is a Must)

The project's AGENTS.md lists its hard rules. Typical ones and how to check them:

| Rule kind | How to check |
|---|---|
| **Output numbers are a contract** | The diff of golden/snapshot files lists only snapshots the spec explicitly allows to change |
| **Visibility stays inside** | No internal-only metric (profit, margin, internal cost, another party's price) in a response or export for an external role; scope comes from the actor, never from a request filter |
| **No client strings in queries** | Request input never reaches a raw expression; new columns and filters are on an allow-list |
| **One formula per metric** | A metric change lands in every place the formula lives (or once in the registry, if one exists) |
| **Ids, not names** | New relations between entities use ids |
| **Baselines only shrink** | The static-analysis baseline file did not grow |
| **Scope** | The project's owned-paths check passes; nothing the plan did not ask for |
| **Target architecture** | New code is in its target layer; legacy code was moved or replaced, not copied |

## 3. Code and architecture (judgment)

Error handling that hides failures (a silent catch, a null instead of an error), wrong edge cases from the
spec, concurrency and partial state, contracts that differ from their files, layer direction (domain must
not use the framework, ORM, SQL or HTTP), and the risky items in the project's decision log: a default, a
rounding or a limit that changes behavior the spec did not decide.

**Prove each finding:** name the input or state and the wrong result. A finding you cannot make concrete is
not a finding. Do not ask for "more" in later rounds; models hyperfocus on one problem per pass.

## Severities

| Severity | Meaning | What happens |
|---|---|---|
| **Must** | A hard-rule break, an AC `missing`, a bug with a concrete failing input | Blocks the PR |
| **Should** | A real problem that does not break a rule: an AC `partial`, a missing edge-case test | Fixed in round 1 only, then becomes Consider |
| **Consider** | An improvement | Listed in the PR, not fixed by the run |

## Report format

```
# Review: <feature>, round <n>

| AC | Status | Evidence |
|---|---|---|
| AC-1 | done | tests/Feature/X.php::test_y |

| # | Severity | Finding | Where | Failing input → wrong result |
|---|---|---|---|---|
| 1 | Must | … | file:line | … |

Insight candidates: <non-obvious things worth recording, or "none">
Verdict: PASS | FIX NEEDED | ROUNDS EXHAUSTED
```

`PASS` when every AC is `done` and there is no Must (and, in round 1, no Should).

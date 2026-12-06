# sdd-workflow-1

Spec-Driven Development, **variant 1 ("factory")**: every stage and every task gets its own fresh agent
with clean context. The main session is only a dispatcher that passes paths, saves reports and stops at
two human gates (spec, plan).

```
/sdd-workflow-1:workflow-1 <request or path of an approved spec>

wf1-spec-creator -> [gate: spec] -> wf1-planner -> [gate: plan]
  -> per task: wf1-implementer (code) -> wf1-test-writer (tests)
  -> full verify -> wf1-reviewer + wf1-verifier (<= 3 rounds) -> wf1-pr-self-review -> ship
```

## Which variant to choose

| | sdd-workflow-1 (this) | sdd-workflow-2 |
|---|---|---|
| Shape | an agent per stage and per task | long main session, one implementer per lane |
| Strength | autonomy, clean context at each step, code and tests written by different agents | fewer tokens, less re-reading |
| Choose for | big features you want to run unattended under a budget | everyday work where cost matters |

Neither is better in general; they are meant to be compared on the same approved spec.

This plugin is **not** the `sdd-workflow` plugin of this marketplace (spec/plan/verify commands) and its
agents are not `code-agents:implementer`; they are prefixed `wf1-` and only work under the skill.

## Contents

- Skill `workflow-1` (orchestrator, started by hand only).
- Agents `wf1-spec-creator`, `wf1-planner`, `wf1-implementer`, `wf1-test-writer`, `wf1-verifier`,
  `wf1-reviewer`, `wf1-pr-self-review`.

## What the project's `AGENTS.md` must declare

The plugin keeps the pipeline rules and reads every project fact from a section `## SDD settings` in the
root `AGENTS.md` (module `AGENTS.md` files hold the narrow test and lint commands). Missing keys fall
back to the defaults in the right-hand column.

| Key | What | Default |
|---|---|---|
| Specs dir / spec template | where specs go | `docs/specs/`, `docs/specs/_template.md` |
| Plans dir / plan template | where plans and review files go | `docs/plans/`, `docs/plans/_template.md` |
| Backlog file | task list, tasks under `## <plan path>` | `backlog.md` |
| Decisions file | run decisions, copied into the PR | `DECISIONS.md` |
| Lanes | id, name, owned paths (tests included), skills, narrow check | none: planner reads module `AGENTS.md` |
| Roles | who sees what, for the spec's access section | none |
| Spec reading list | requirements, personas, scenarios, architecture docs | none |
| Plan checklist | rules every plan must carry | none |
| Test paths | where tests and stories live | none |
| Protected files / Snapshot update command | files that must stay byte-identical, how to refresh | none |
| Verify command (full / scoped / plan) and Verify success line | the project check | module checks |
| Owned-paths check / Brief command / Run-cost command | optional helper scripts | none |
| UI check | how to start the app and which browser tool | none |
| Ship command | push + PR, last line `SHIP OK` | `git push` + `gh pr create` |

Ready-made stack skills (Laravel, Vue 2, ClickHouse, MySQL, onion architecture) come from
`laravel-vue-skills`, review rules and security from `review-gate`, retro and insights from `sdd-ledger`.
They install automatically as dependencies.

## Install

```
/plugin marketplace add burnjohn/ai-demo-marketplace
/plugin install sdd-workflow-1@ai-demo-marketplace
```

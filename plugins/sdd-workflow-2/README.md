# sdd-workflow-2

Spec-Driven Development, **variant 2 (token-saving)**: a long main session writes the spec and the plan
and orchestrates the run; one `implementer` per lane writes code and tests together and hands off after
3–5 tasks or about 150 tool calls (a fresh agent is cheaper than a long-lived one); one `reviewer` is the
single gate (plan verification, code and architecture review; Must / Should / Consider, at most 3 rounds).
Screens are checked after each lane that changes them, and again at the end. Why the hand-off and check rules look like this: `docs/lessons-2026-12.md`.

```
/sdd-workflow-2:write-spec -> [approve] -> /clear -> /sdd-workflow-2:write-plan -> [approve]
  -> /sdd-workflow-2:run-plan: lanes (implementer) -> full verify -> UI check -> reviewer -> ship
```

The three skills are user-invocable, so no separate commands are shipped.

## Which variant to choose

| | sdd-workflow-1 | sdd-workflow-2 (this) |
|---|---|---|
| Shape | an agent per stage and per task | long main session, one implementer per lane |
| Strength | autonomy, clean context at each step | fewer tokens, less re-reading |
| Choose for | big features run unattended | everyday work where cost matters |

Neither is better in general; they are meant to be compared on the same approved spec.

This plugin is **not** the `sdd-workflow` plugin of this marketplace, and its `implementer` is not
`code-agents:implementer`; always address it as `sdd-workflow-2:implementer`.

## Contents

- Skills `write-spec`, `write-plan`, `run-plan` (main session).
- Agents `implementer` (one lane) and `reviewer` (one gate).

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
/plugin install sdd-workflow-2@ai-demo-marketplace
```

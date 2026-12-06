---
name: workflow-1
description: "Runs a feature through Spec-Driven Development with a separate fresh agent per stage and per task (spec, plan, implement, test, verify, review, PR self-review), under a /goal with a budget. Suited to big autonomous features. Variant 1 of two: the token-saving alternative is sdd-workflow-2 (write-spec, write-plan, run-plan). Different from the sdd-workflow plugin. Started by a person with /sdd-workflow-1:workflow-1, never automatically."
disable-model-invocation: true
argument-hint: "<request, or the path of an approved spec to start from the plan>"
---

# Workflow 1: an agent per stage and per task

The "factory" variant of Spec-Driven Development. Choose it for big features you want to run autonomously
with clean context at every step. It costs more tokens than `sdd-workflow-2` (a long main session with
lane agents); neither is better in general. Run it only when a person types
`/sdd-workflow-1:workflow-1`. Do not mix its `wf1-*` agents with the agents of `sdd-workflow-2`.

You, the main session, are a **dispatcher**: you write no spec, plan, code or tests yourself. You start the
`sdd-workflow-1:wf1-*` agents in order, pass each a brief of paths, move their reports into files, and stop
at the gates. No agent starts another agent.

Request: $ARGUMENTS

## Project settings (stated once)

Everything project-specific lives in the project's root `AGENTS.md`, section `## SDD settings`. Read it
first. Defaults when a key is missing:

| Key | Default |
|---|---|
| Specs dir / spec template | `docs/specs/`, `docs/specs/_template.md` |
| Plans dir / plan template | `docs/plans/`, `docs/plans/_template.md` |
| Backlog file | `backlog.md` (tasks under `## <plan path>`) |
| Decisions file | `DECISIONS.md` (run decisions under `## Current run (<slug>, workflow-1)`) |
| Verify command | the checks listed in the module `AGENTS.md` files; success line in `Verify success line` |
| Owned-paths check | none (skip) |
| Ship command | `git push` + `gh pr create`, PR body from spec, plan and decisions; last line `SHIP OK` |
| Run-cost command | none (report agent counts only) |

Below, `<verify>` and `<ship>` mean those commands, `<plan>` the plan file.

## Start

- **The request is the path of a spec with `status: approved`** and no `NEEDS CLARIFICATION`: skip stage 1
  and Gate 1 and start at stage 2. This is how a comparison run starts, so that both variants build the
  same spec. Start no `wf1-spec-creator`.
- **Branch.** Work on a feature branch, never on the default branch.
- **Goal and budget.** The run is long and you must not stop between tasks. After Gate 2, set the goal, with
  the budget the person gave (ask once if they gave none):

  ```text
  /goal the backlog has no open tasks for <plan> (contents shown);
  <verify> (full, for <plan>) ended with its success line (output shown);
  the review report has no Must finding, OR 3 review rounds are used up;
  <ship> ended with SHIP OK (output shown).
  Budget: at most <N> agents or <X> hours, then stop and write a report.
  ```

- **Keep your own context small.** You hold paths and verdicts, not contents: never read the code, the diff
  or a test file yourself, and never paste an agent's report into the next agent's brief. From a verify
  run keep the last 30 lines.

## Stages and their files

| # | Stage | Agent (fresh each time) | Output |
|---|---|---|---|
| 1 | Spec | `sdd-workflow-1:wf1-spec-creator` | `<specs dir>/YYYY-MM-DD-<slug>.md` |
| — | **Gate 1:** person approves the spec | — | `status: approved` |
| 2 | Plan | `sdd-workflow-1:wf1-planner` | `<plans dir>/YYYY-MM-DD-<slug>.md`, tasks in the backlog |
| — | **Gate 2:** person approves the plan | — | `status: approved`, `base: <sha>` |
| 3 | Code, per task | `sdd-workflow-1:wf1-implementer` × N (one per task) | production code |
| 4 | Tests, per task | `sdd-workflow-1:wf1-test-writer` × N (one per task) | tests, task ticked in the backlog |
| — | Integration | you | full `<verify>` output |
| 5 | Review, ≤ 3 rounds | `sdd-workflow-1:wf1-reviewer` + `sdd-workflow-1:wf1-verifier` | `<plans dir>/<plan>.review.md` |
| 6 | Before push | `sdd-workflow-1:wf1-pr-self-review` | `<plans dir>/<plan>.self-review.md` (GO / NO-GO) |
| 7 | Push and PR | `<ship>` | PR, CI watch |

## 1. Spec

Start `wf1-spec-creator` with: the request, the spec path. When it returns questions, ask the person
(`AskUserQuestion`, its recommended defaults first), then start a **new** `wf1-spec-creator` with the spec
path and the answers. Repeat until `grep -n "NEEDS CLARIFICATION" <spec>` finds nothing.

**Gate 1.** Show the spec path and its ACs; the person approves (you set `status: approved`) or asks for
changes (a new `wf1-spec-creator` with their comment). Commit the spec.

## 2. Plan

Start `wf1-planner` with the spec path and the plan path. **Gate 2.** The person approves the plan; set
`status: approved`, commit spec and plan, write that commit into the plan as `base: <sha>`.

## 3–4. Per task: implementer, then test-writer

For each open task in the plan's section of the backlog, in order:

1. Start a **new** `wf1-implementer`: spec path, plan path, task id. Nothing from earlier agents. Tasks run
   one at a time, in the plan's order, in this checkout: no parallel agents and no `isolation: worktree`
   (a local container stack usually mounts the main checkout).
2. Copy its `## Decisions I made` into the decisions file under `## Current run (<slug>, workflow-1)`, in
   the file's entry format (the ship step copies that section into the PR body).
3. Start a **new** `wf1-test-writer`: spec path, plan path, task id. Never the implementer's report.
4. Green → the task is ticked; commit it (`feat|fix(<scope>): T<n> …`).
   Red → start a new `wf1-implementer` with the task id and the failing test output, then a new
   `wf1-test-writer`. **At most 3 cycles per task**; after that stop and ask the person.
   Blocked → ask the person; record the answer in the decisions file.

Count the agents you start; the count is part of the comparison.

## Integration

This is the first run of the whole check: the per-task agents ran only narrow commands. Run `<verify>` in
its full mode for the plan yourself, on a clean tree, and note the commit it ran on (`git rev-parse HEAD`)
as `verified: <sha>`: the output itself carries no commit. Red → a new task in the backlog for the failing
part, then stages 3–4 for it.

## 5. Review: reviewer + verifier, at most 3 rounds

Start `wf1-reviewer` and `wf1-verifier` in parallel, each with: `Round n/3`, the spec, the plan, the base
ref, the full verify output and the decisions file. Append the round to `<plans dir>/<plan>.review.md`
in the shape the ship step reads (it counts `# Review: … round n` headings and takes the **last**
`Verdict:` line):

```
# Review: <feature>, round <n>
<wf1-reviewer report: ## Code and architecture … Verdict: …>
<wf1-verifier report: ## Acceptance criteria … Verdict: …>
Verdict: <the worse of the two: ROUNDS EXHAUSTED > FIX NEEDED > PASS>
```

You count the rounds; never a fourth.

- **Must** (from either) → new tasks in the backlog → stages 3–4 → full `<verify>` → next round with
  only the fix diff and the earlier findings.
- **Should** → fixed in round 1 only; later rounds treat it as Consider.
- **Consider** → listed in the PR, not fixed.
- Both `PASS` → stage 6. `ROUNDS EXHAUSTED` → stop; the person decides (fix by hand, a draft PR via
  `<ship>` with its draft option, or drop it).

## 6. PR self-review

Start `wf1-pr-self-review` with the spec, plan, base ref, review file, the last full verify output with its
`verified: <sha>`, and the decisions file. Save its report to `<plans dir>/<plan>.self-review.md` and
commit it; **never append it to `<plan>.review.md`** (the ship step takes that file's last `Verdict:` line).
`NO-GO` → its reasons become tasks (stages 3–4) and you run it again, at most twice; then the person
decides. `GO` → stage 7.

## 7. Ship

Run `<ship>` for the plan (use a draft PR in a comparison run). Its last line is `SHIP OK`. Never merge.

## End

Report: the agents started per stage (spec-creator, planner, implementer, test-writer, reviewer,
verifier, pr-self-review), the red cycles per task, review rounds and Must count, time to PR, the PR link.
These are the Workflow 1 side of a comparison with `sdd-workflow-2`; take the cost from the project's
run-cost command if `## SDD settings` has one, not from your own count of tokens. Delete the plan's tasks
from the backlog. Offer `/sdd-ledger:workflow-retro` for this run; do not run it unasked.

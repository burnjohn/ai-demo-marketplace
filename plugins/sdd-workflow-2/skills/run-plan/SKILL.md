---
name: run-plan
description: "Stages 3–5 of Spec-Driven Development variant 2 (sdd-workflow-2) for the MAIN session: executes an approved plan under /goal — hands lanes to sdd-workflow-2:implementer agents with a brief, runs lanes in order, recreates an implementer when it hands off (context running out, 5–8 tasks done, blocked), integrates, runs the full check itself, runs the sdd-workflow-2:reviewer gate (max 3 rounds) and ships. Use when the user says 'run the plan', /run-plan, or after a plan is approved. Different from the sdd-workflow plugin's run-plan command."
---

# Run a plan (main session = orchestrator)

You own the run. Subagents do one lane or one review and return a short report. Memory lives in files:
the backlog, the decisions file, the spec and the plan. You never hand anyone the conversation.

**Project settings:** `## SDD settings` in the root `AGENTS.md` (defaults are listed in the `write-spec`
skill of this plugin). Below, `<verify>`, `<ship>` and `<brief>` mean the project's Verify, Ship and Brief
commands; `<plan>` is the plan file.

## Start

1. Check the plan has `status: approved`. Commit the spec and the plan, then write that commit into the plan's
   frontmatter as `base: <sha>`: owned paths and the reviewer's diff are measured from it.
2. Set the goal. The `/goal` evaluator sees only the conversation, so the condition asks for shown output,
   and the prompt carries a budget, because the Stop hook cannot tell an exhausted limit from unfinished
   work:

   ```text
   /goal the backlog has no open tasks for <plan> (contents shown);
   <verify> (full, for <plan>) ended with its success line (output shown);
   <plans dir>/<plan>.ui-check.md ends with "Verdict: pass", or says why no UI check was needed (shown);
   the review report has no Must finding, OR 3 review rounds are used up;
   <ship> ended with SHIP OK (output shown).
   Budget: at most <N> lane-agents or <X> hours, then stop and write a report.
   ```

3. Quick mode: do it yourself, run the scoped verify, done. Small mode: work through the backlog yourself,
   then go to *UI check*. Big mode: continue below.

## Lanes

- **L0 first, alone.** Run it (yourself or one `sdd-workflow-2:implementer`), commit it. Nothing else starts
  before the contract exists.
- **Then the other lanes, in order, in this checkout.** Do not use `isolation: worktree` when the project's
  containers or services mount the main checkout: verify in a worktree would test other code. If
  `## SDD settings` says worktrees are safe and the lanes are independent, they may run in parallel.
  Commit after each lane.
- **Brief = paths and the lane block, not history.** Generate it with `<brief>` (lane block from the plan
  plus its open tasks from the backlog); if the project has no brief command, paste those two yourself.
  Add the spec path. Nothing else.
- **Fresh agent, not a resumed one.** Every hand-off gets a new `sdd-workflow-2:implementer`: a resumed
  agent brings its whole full context back.

## Hand-off and recreation

An implementer stops and hands off when any of these is true: it finished 5–8 tasks, its context was
compacted or is near ~500k tokens, a task stayed red after 5 attempts, or it is blocked (a contract does not
fit, a file outside its owned paths is needed). It writes the hand-off into its lane section in the
backlog and returns.

On a hand-off you:
1. Read its report and the hand-off note. Copy its `## Decisions I made` into the decisions file and record
   its insight candidates with `sdd-ledger:engineering-insights` if they qualify.
2. If it is blocked, decide: change the contract yourself (then tell every lane), move the task, or ask the
   person. Record the decision in the decisions file.
3. Otherwise start a **new** `sdd-workflow-2:implementer` for the same lane with a fresh brief. Open tasks
   and the hand-off note are in the backlog.

## Integration

Merge the lanes, remove mocks, then run the long checks **yourself**, not in a subagent (your prompt cache
lives longer than a subagent's): `<verify>` in full mode for the plan. A red result goes back to the owning
lane as a task, with the output, or you fix a seam yourself.

## UI check

When the change touches anything a person sees, run the `laravel-vue-skills:ui-check` skill **yourself**
(the subagents have no browser): start the app as `## SDD settings` says (`UI check`), walk the spec's
screen scenarios through the browser tool and write `<plans dir>/<plan>.ui-check.md`. A `fail` row becomes a
task for the owning lane; after the fix, rerun only that scenario. Never write end-to-end test files instead
unless the project has an e2e suite.

## Review (the gate, once per branch)

Start one `sdd-workflow-2:reviewer` with: the round (`Round 1/3`), the spec, the plan, the contracts, the
base ref, the output of the full `<verify>`, the UI check report, and the decisions file. Append each
round's report to `<plans dir>/<plan>.review.md` (the file keeps all rounds; the last verdict counts).
**You count the rounds: never start a fourth reviewer for the same branch.**

- **Must** findings become backlog tasks for the owning lane. The reviewer fixes nothing.
- **Should** findings are fixed in round 1 only; after that they become **Consider**.
- **Consider** findings are not fixed; they go into the PR as a list.
- Rounds 2 and 3 get only the fix diff and the earlier findings. **At most 3 rounds.** If round 3 ends with
  `ROUNDS EXHAUSTED`, stop: no more fixes, no ship. Hand the report to the person; they decide whether to
  fix by hand, ship a draft PR (`<ship>` with its draft option) or drop the change.

## Ship

Run `<ship>` for the plan. By default it verifies, pushes, opens the PR from the files and watches CI when
the repository has a CI workflow; its last line is `SHIP OK`. Never merge. If CI is red while `<verify>` was
green, fix the script, not the feature.

## End

Report: lanes and how many agents each took, review rounds, the PR link, open decisions for the person.
Delete the plan's tasks from the backlog. Offer `/sdd-ledger:workflow-retro`; do not run it unasked.

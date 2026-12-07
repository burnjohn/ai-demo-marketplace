---
name: write-plan
description: "Stage 2 of Spec-Driven Development variant 2 (sdd-workflow-2), run in the MAIN session after /clear: turns an approved spec into a plan of lanes (for example backend, frontend, database) with tasks, owned paths, contracts written first in lane 0, and a test per AC, and fills the backlog. Decides the mode (Quick, Small, Big) and whether lanes may run in parallel. Use when an approved spec needs a plan, or the user says 'plan it', /write-plan. Different from the sdd-workflow plugin's plan command."
---

# Write a plan (main session)

The plan is the hand-off to executors: they get a block of it, never this conversation. Write it in the
main session after `/clear`, reading the spec from its file.

**Project settings:** `## SDD settings` in the root `AGENTS.md` (defaults are listed in the `write-spec`
skill of this plugin: plans in `docs/plans/`, template `docs/plans/_template.md`, backlog `backlog.md`,
lanes from `Lanes`).

Output: `<plans dir>/YYYY-MM-DD-<slug>.md` from the plan template (same date and slug as the spec) and the
lane tasks in the backlog file. The plan is a working file of the run: it is deleted after merge, and
unfinished tasks move to the backlog.

## Gate first

`grep -n "NEEDS CLARIFICATION" <spec>`: any match, or a spec without `status: approved`, means stop and
tell the person. The spec is input; do not edit it. A requirement you think is wrong becomes a
recommendation in your reply.

## Choose the mode

| Mode | When | How it runs |
|---|---|---|
| **Quick** | 1–3 files, no contract or schema change | The main session does it itself, no subagents, then the verify command |
| **Small** | up to ~10 tasks, one layer or a short chain | The main session works through the backlog under `/goal`; one `sdd-workflow-2:reviewer` at the end |
| **Big** | ~10+ tasks, or several layers (backend + frontend + database) | Lanes, each run by one `sdd-workflow-2:implementer`; parallel only where lanes are independent |

## Lanes (Big mode)

A lane is a run of tasks in one part of the code that one implementer does in one go (the project's
`Lanes`, for example `backend`, `frontend`, `database`). Not one agent per task: one per lane, recreated
when its context runs out.

- **L0 — contract, always sequential, committed first** when anything crosses a boundary: schema,
  API shape, shared types, error format. Each contract is a file. Executors never change it. Add an empty
  `## Contract changes` section to the plan: the main session logs every change made during the run there,
  one dated line each, and implementers re-read it before each boundary task.
- **Serving side first.** When a lane consumes a contract another lane serves (a UI on an API), order or
  split the tasks so the serving tasks land first, or say in the consuming lane's block that it works on a
  fake until a named task is done and then switches to the real side.
- **Parallel lanes only when they are really independent:** different owned paths, connected only through
  the L0 contract. Backend and frontend after L0 usually are. Two lanes that need the same file are one lane
  or run in order. More than 3 parallel lanes: split into several PRs.
- **3–5 tasks per lane-agent.** A lane with more tasks is still one lane; the orchestrator recreates its
  agent after each hand-off. A lane that is several times larger than the others (a whole UI next to a
  small backend) is split into two lanes with separate owned paths, or it becomes the critical path.

## Tasks

Each task: id (`T1`…), what to do, the ACs it closes, the test that proves it (the implementer writes it
with the code), and the narrow check command from the module's `AGENTS.md` (a `--filter`, not the whole
suite). Every AC maps to at least one task and one test, except a screen AC (what a user sees in the app),
which may map to a **UI check scenario** instead (`laravel-vue-skills:ui-check`): list those scenarios
under `## UI check` in the plan (AC, role, route, what to see, and the lane that owns it, so the scoped
UI check after that lane knows what to walk). **No end-to-end lane, task or test file**
unless `## SDD settings` says the project has an e2e suite; the main session's UI check step covers the
real app.

## Project rules the plan must carry

Read the root `AGENTS.md` and the `AGENTS.md` of every touched module; put their traps into the lane's
**Gotchas**. Always include:

- everything under `Plan checklist` in `## SDD settings`;
- **Protected snapshots:** list those the spec allows to change; every other one stays byte-identical;
- **Skills per lane** from the `Lanes` key (or the skills table in the root `AGENTS.md`); name at most two
  per lane, namespaced (`laravel-vue-skills:…`).

## Reply

The plan path, the mode with one line why, the lanes with their dependencies and which run in parallel,
and any recommendation about the spec. The person approves the plan before execution starts.

# Lessons from a run: why 1.1.0 changed

> One real run, reviewed with a retro. The numbers explain the rules added in 1.1.0. Project details are
> left out on purpose; only what matters for the workflow is kept.

## The run

A web app in two modules: a React UI and a Python API on a document database, run locally through
emulators. Two stages, each with its own plan and gates:

1. Port a large single-file prototype to a modular React app, fix its defects, add new screens.
2. Add the API server, real sign-in, an authoring area (editor, publishing, video upload, blocks) and the
   pages that depend on it.

Shape: a long main session as orchestrator, one architect (Opus) per stage for the plan, two lane
implementers (Sonnet), one checking agent (Sonnet) that walked every gate in a browser. In other words,
the sdd-workflow-2 shape, with one deviation that turned out to be the main cost: the same two
implementers were kept for the whole run and fed each next phase by message.

| | Value |
|---|---|
| Agents | 6 (2 architects, 2 implementers, 1 checker, 1 server implementer) + the main session |
| Output tokens | ~3.5M agents, ~0.3M main session |
| Cache-read tokens | ~1.0B agents, ~0.14B main session; cache hit 99% |
| Tool calls | ~2,100 agents, ~300 main session |
| Active time | ~1 h 45 min over both stages; parallelism ~2.8x |
| Gates | 9, all green in the end; 4 needed a second round, 1 a third |

## What worked

- **An inventory before the plan.** For the port, the architect listed every behaviour of the prototype
  (214 rows) with its target module. The list became the parity checklist, and it caught a row marked
  done that was not.
- **A gate after every phase, in a real browser.** It found every serious bug that unit tests missed:
  audio missing from streamed video (a "light" build of the player library dropped the separate audio
  track), a layout broken above one width, a mini player covering content, a whole authoring UI built
  against a private fake while the real API was ready.
- **Owned paths and an import-boundary lint.** Lanes never edited the same files.
- **The API lane ran a phase ahead of the UI lane,** so the UI had real endpoints to build on.

## What cost too much, and the rule it led to

| Finding | Evidence | Rule in 1.1.0 |
|---|---|---|
| Long-lived implementers | average context per call ~520k (UI lane, 900 calls), ~390k (other lane) | hand off after 3–5 tasks or ~150 tool calls; never feed a finished implementer new work by message |
| Contract changes sent by chat | one implementer missed messages sent while it worked and built a full UI on its own fake; one extra round | contract change = contract file + a dated line under `## Contract changes`; implementers re-read it before boundary tasks; the brief says which lanes are done |
| Shared machine | three incidents: a stop-by-name killed another agent's emulator (twice), a seed wrote into another agent's emulator | own port range per agent; stop only recorded PIDs; never seed or reset a service you did not start |
| Fixes breaking neighbours | a layout fix broke the contents rail; a third gate round | after a fix, re-check the scenarios next to it; scoped UI check after each lane |
| Screenshots read one by one | ~400 screenshots went into the checker's context | compare screenshots with a pixel-diff script; look only at the ones that differ |
| Main session woken by a file watcher | ~70 wake-ups, each re-sending the whole main-session context | no polling; report on agent completion and on each gate |
| One lane far larger than the other | the UI lane was the critical path (900 calls against ~300) | split an oversized lane into two with separate owned paths |

Estimated effect of the rules on a run like this one: tokens 2–2.5x lower, active time down by about a
third. The estimate comes from this run alone; check it with a retro on the next one.

## Not changed, on purpose

- Project rules found in the run (reviewing UI copy in the project's language, running the project's design
  skills) belong in `Plan checklist` under `## SDD settings` in the project's `AGENTS.md`, not in the plugin.
- The UI check stays in the main session, as before: its prompt cache lives longer than a subagent's.

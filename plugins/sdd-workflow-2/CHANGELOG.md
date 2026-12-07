# Changelog

## 1.1.0

Lessons from a 6-agent run (React port + server + Studio, ~3.5M output tokens; retro in the run's
`docs/retros/ledger.md`). Average context per implementer call had reached ~520k because agents were kept
across phases.

### Changed
- Hand-off sizing: 3–5 tasks or ~150 tool calls per implementer (was 5–8 tasks or ~500k tokens); tool calls
  are a count the agent can see. `run-plan` forbids feeding a finished implementer the next batch by message.
- `write-plan`: a `## Contract changes` log in every plan; serving side of a contract first; an oversized
  lane is split; UI check scenarios name their owning lane.
- `run-plan`: contract changes go into the contract file and the log, not only into chat; the brief carries
  a port range and which lanes are done; a scoped UI check after each lane that changes screens, with
  screenshots compared by a pixel-diff script; no polling or file-watcher loops in the main session.
- `implementer`: re-reads contracts before boundary tasks; builds against the real side once its lane is
  done; shared-machine rules (own ports, stop only own PIDs, never seed a service it did not start).

## 1.0.0

- Initial release: SDD variant 2, decoupled from any project. Paths, lanes, commands and business rules
  come from the project's `AGENTS.md` section `## SDD settings`, with documented defaults.
- Depends on `laravel-vue-skills`, `review-gate` and `sdd-ledger` (namespaced skill references).

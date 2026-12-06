# sdd-ledger

Learning loop for spec-driven (SDD) runs.

| Skill | Purpose |
|---|---|
| `workflow-retro` | Manual retrospective of a multi-agent run: timeline, tokens per phase, handoff signals, recommendations with a concrete `Target`. Writes a ledger entry (default `docs/retros/ledger/`) and a machine-readable run record (default `docs/retros/runs/`). |
| `engineering-insights` | Appends short, dated engineering lessons to the `INSIGHTS.md` next to the touched module's `AGENTS.md`, reading the file first and never overwriting. |

## Install

```
/plugin install sdd-ledger@ai-demo-marketplace
```

## Notes

- Folders and module names are defaults; the project's `AGENTS.md` can declare others.
- `workflow-retro` can use a project-provided cost script (default `scripts/run-cost.sh`) for run totals. The
  plugin does not bundle one; without it, totals are reported as `not reported` rather than estimated.
- `workflow-retro` runs only when invoked; `engineering-insights` never promotes lessons to rules itself.
- No dependencies.

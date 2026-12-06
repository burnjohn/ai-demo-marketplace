# ai-demo-marketplace

**AI Demo Marketplace** — a public **Claude Code plugin marketplace** built for the *AI Agentic Engineering* workshop. It's a catalog you add once, then install shared plugins from: skills, agents, hooks, and MCP servers.

The catalog lives separately from any product — its own owner, its own release cadence. A product release must not force a plugin release, and vice versa.

> **This first commit is the baseline.** It ships the marketplace structure and docs with an **empty plugin catalog**. Real plugins, a validation script, CI, and a catalog website are added stage by stage during the workshop — each on its own branch.

## Add the marketplace (once)

```
/plugin marketplace add burnjohn/ai-demo-marketplace
```

## Install a plugin

```
/plugin install <plugin-name>@ai-demo-marketplace
```

`<plugin-name>` is the `name` of an entry in `.claude-plugin/marketplace.json`; `ai-demo-marketplace` is the catalog name.

The catalog currently ships six plugins in three layers — knowledge packs (`frontend-skills`,
`typescript-skills`, `testing-skills`), agents (`research-tools`, `code-agents`), and a workflow
(`sdd-workflow`). Each layer is installable on its own; `sdd-workflow` pulls what it needs through its
declared `dependencies`. See [`plugins/README.md`](./plugins/README.md) for the dependency table.

## Catalog

| Group | Plugins |
| --- | --- |
| React / Next.js course stack | `research-tools`, `frontend-skills`, `typescript-skills`, `testing-skills`, `code-agents`, `sdd-workflow` |
| Laravel / Vue SDD pipelines | `sdd-workflow-1` (a separate agent per stage), `sdd-workflow-2` (a longer main session takes more tasks); shared `laravel-vue-skills`, `review-gate`, `sdd-ledger` |
| Kits | `presentation-kit`, `demo-video-kit`, `productivity-kit`, `seo-kit`, `security-kit` |

Both SDD pipelines read project facts (paths, lanes, commands, roles) from a `## SDD settings` section in the project's `AGENTS.md`; see each plugin's README.

## Updating (two different things)

| Command | What it does |
| --- | --- |
| `/plugin marketplace update` | Refreshes the **catalog** — pulls the current list of available plugins/versions |
| `/plugin update <plugin>@ai-demo-marketplace` | Updates an already **installed plugin** to a new version |

Refreshing the catalog does not update installed plugins by itself.

## Repository layout

```
.claude-plugin/marketplace.json   # the catalog (plugin registry)
plugins/                          # each plugin in its own subdirectory — see plugins/README.md
docs/PLUGIN-GUIDELINES.md         # plugin anatomy (manifest, dependencies)
docs/SECURITY.md                  # permissions, secrets policy
docs/RELEASES.md                  # SemVer, tags, update, rollback
CODEOWNERS · CONTRIBUTING.md
```

## Workshop stages

The baseline is deliberately minimal so we can build it up live. Later branches add, roughly in order:

1. The first real plugins (a skill, a read-only agent).
2. A structural linter (`scripts/validate-marketplace.mjs`) — secrets / absolute-path / escape checks, invisible Unicode, binaries, an owner per plugin. ✅
3. GitHub Actions CI (`.github/workflows/validate.yml`) running the linter + `claude plugin validate`, actions and CLI pinned. ✅
4. Release/rollback helpers and a catalog website (GitHub Pages).

## Contributing

Before adding a plugin, read [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`docs/PLUGIN-GUIDELINES.md`](./docs/PLUGIN-GUIDELINES.md).

## Principles

- **Explore first, standardise later** — don't over-engineer governance before 2–3 real plugins exist.
- **Pin versions, don't auto-update** external dependencies; update deliberately.
- **Portability:** keep `SKILL.md` compatible (Markdown + YAML frontmatter) with other agents.

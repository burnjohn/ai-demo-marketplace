# laravel-vue-skills

Eight skills for a **Laravel 12 + PHP 8.4** backend (MySQL for reference data, ClickHouse for statistics) with a
**Vue 2.7** single-page frontend. The examples use a generic multi-tenant order-reporting app (accounts, merchants,
partners, an internal-only `margin` metric), so the rules transfer to any reporting product with role-based access.

## What it provides

| Skill | Triggers when you... |
| --- | --- |
| `laravel-best-practices` | write or review PHP: strict types, readonly DTOs and enums, FormRequests, thin controllers, API Resources, `config()` over `env()`, safe query building (no client strings in raw SQL), Pint and Larastan, N+1 and chunking |
| `phpunit-testing` | write, run or review tests: unit vs feature, real MySQL and ClickHouse, `DatabaseTruncation` instead of transactions, factories, golden snapshots, role and access tests, avoiding false-green runs |
| `onion-architecture` | decide which layer code belongs in (Domain, Application, Infrastructure, Presentation), bind ports in a ServiceProvider, write or fix `deptrac.yaml` |
| `clickhouse-best-practices` | add or change a ClickHouse table, materialized view, dictionary or query: engines, `ORDER BY`, weighted ratios, source-table choice, parameterized SQL, safe ad-hoc queries |
| `mysql-table-design` | add a MySQL table or Laravel migration: InnoDB, keys, utf8mb4, enum vs lookup table, soft delete, tables that feed ClickHouse dictionaries |
| `vue2-best-practices` | write or review a `.vue` component, Pinia store or vue-router 3 route: props down and events up, computed vs watch, large tables, accessibility, Vue 3 portability |
| `frontend-architecture` | place frontend code (app, components, reports, api, stores, access), keep business rules out of the UI, put report parameters in the URL, enforce import boundaries |
| `ui-check` | finish a change a person would see: the agent opens the running app through the Playwright MCP, walks the scenarios as each role and writes a pass/fail report with screenshots (needs the Playwright MCP server in your project) |

Each skill ships its own `examples.md` and `references.md` where relevant. Skills point at the project's
`AGENTS.md` for project-specific facts (where the architecture doc, migrations or the test command live), so keep that
file up to date.

## Install

```
/plugin marketplace add burnjohn/ai-demo-marketplace
/plugin install laravel-vue-skills@ai-demo-marketplace
```

Skills are addressable as `laravel-vue-skills:<name>`, for example `laravel-vue-skills:onion-architecture`.

## Notes

- `frontend-architecture` here targets Vue 2.7 with Pinia and vue-router 3. The `frontend-skills` plugin has a skill of
  the same name for React; the plugin namespace keeps them apart.
- Some rules are paraphrased from MIT (Laravel Boost) and Apache 2.0 (ClickHouse agent skills) projects. Attribution
  and license texts are in [THIRD_PARTY.md](THIRD_PARTY.md).

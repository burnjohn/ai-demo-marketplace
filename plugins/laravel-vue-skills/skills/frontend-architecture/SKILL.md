---
name: frontend-architecture
description: "Place frontend code in a layered Vue SPA structure (src: app, design, components, reports, api, stores, access). Enforce: no business rules in the UI, all report params in the URL, the OpenAPI contract is the only bridge to the backend, capabilities only hide UI, a dev-only actor switcher lives in the shell."
when_to_use: "Adding a report, component, store or API call and deciding where it goes; splitting a large view; moving legacy code into the layered structure; reviewing import boundaries or a PR that adds a formula, permission check or filter to the UI; setting up lint rules or frontend tests. NOT for how a component or store behaves (props, computed, Pinia, router, performance) - that is vue2-best-practices."
version: 1.0.0
---

# Frontend Architecture - Where Code Lives

Placement and boundary rules for a Vue SPA. Behaviour rules are in
[vue2-best-practices](../vue2-best-practices/SKILL.md).

Source of truth: the project's frontend architecture document (its AGENTS.md lists where it lives) plus the product
spec. This document is a **target shape**, not a description of any one codebase.
Examples: [examples.md](examples.md). Sources: [references.md](references.md).

The examples use a multi-tenant reporting app with three kinds of users: internal staff, merchants and partners.

## Severity

- **CRITICAL** — leaks business rules or data; fix before merge
- **HIGH** — breaks a boundary; fix when touching the area
- **MEDIUM** — consistency

## Where we are and where we go

The UI is a separate frontend part (code in `src/`) with its own `package.json`, container and `AGENTS.md`, talking to
the backend only through an OpenAPI contract. Older code that built **column names and filters by raw field name** in
a DTO should be migrated step by step. Each migration step is its own feature spec; do not restructure as a side
effect of another change.

## Layout (CRITICAL)

```
src/
    app/          bootstrap, router, shell (header, actor switcher / sign-in), error boundary
    design/       tokens (CSS variables / SCSS), base styles, icons. No logic.
    components/   ReportPage, FilterPanel, ReportTable, TrendChart, ShareChart, states
    reports/      one folder per report: config + thin page
    api/          typed client from / checked against the OpenAPI file; the only place that calls HTTP
    stores/       one store per report + shared stores; URL <-> store sync
    access/       current actor and capabilities from GET /api/me
    lib/          pure helpers with no domain knowledge (format, url-codec, debounce)
  tests/          setup + shared fixtures (next to src/)
```

Dependency direction (arrows = "may import"):

```
app  ->  reports  ->  components  ->  design
 |          |             ^
 |          +-> stores -> api          access is imported by app, stores, components (read-only)
 +--------------------------------> lib (anyone)
```

| Folder | Holds | May import | Must not |
|---|---|---|---|
| `design/` | Tokens, base styles, icon set | nothing | contain behaviour or data |
| `lib/` | Pure helpers (number/date formatting, query-string codec) | nothing in `src/` | know a report, a metric or a role |
| `api/` | Generated/typed client, request and response types, error mapping | `lib` | import Vue components, stores or `access` |
| `access/` | `useAccessStore`: actor, role, capabilities; `can(...)` helpers | `api` | decide permissions; only reflect what `/api/me` returns |
| `stores/` | Report stores (filters, rows, status), URL sync composables | `api`, `access`, `lib` | import components or pages |
| `components/` | Reusable UI taking props, emitting events | `design`, `lib`, other `components` | import `api`, `stores`, `reports`; know a concrete report |
| `reports/<id>/` | `config.js` + `Page.vue` | `components`, `stores`, `access`, `lib` | import another report; call `api` directly |
| `app/` | Router, shell, actor switcher, plugin registration | everything | hold report logic |

### `reports/` — a report is config + a thin page (HIGH)

```
reports/sales-by-account/
  config.js       id, title, columns, filters, charts, default params  (data only)
  Page.vue        <ReportPage :config="config" :store="useSalesByAccountStore()" />
  store.js        (or stores/salesByAccount.js) filters/rows/status + load()
```

- `config.js` is **declarative**: column keys, labels, units (`money`, `percent`, `count`), filter
  ids, chart kinds. Keys must exist in the OpenAPI schema for that named report.
- `Page.vue` is wiring: <= ~40 lines, no `computed` that transforms rows, no `if (side === ...)`.
- Adding a report = a new folder + a route entry. If you edit `ReportTable.vue` to add a report,
  the component is not generic enough; fix the component.
- Two reports sharing a thing -> promote it to `components/` or `lib/`, never import across reports.

### `components/` (HIGH)

- `ReportPage` (layout: title, filter panel, table, charts, states), `FilterPanel`, `ReportTable`,
  `TrendChart`, `ShareChart`, `StateLoading/Empty/Error/Partial`, `ActorBadge`.
- Props in, events out. No store imports. They render what they are given: totals, "Other" slice,
  weighted percentages all arrive from the API.
- Wrap third-party widgets (`b-table`, `vue-multiselect`, `vue-google-charts`) in our own
  components so the library can change without touching reports.
- Every component handles loading, empty, error and partial-data .

### `api/` (CRITICAL)

- One function per OpenAPI operation: `runReport(reportId, params)`, `exportReport(...)`,
  `getMe()`, `getAccounts(...)`. Types come from the OpenAPI file (generate with `openapi-typescript`
  or check with a contract test); no hand-written drift.
- The client sends **a named report + parameters**. It never builds column expressions, raw
  filters or SQL-like operators (`['margin', '>', 0]`).
- Central error mapping: 401/403 -> access state, 422 -> field errors, 5xx -> error state.
- Axios instance configured once here (base URL, actor header in dev mode).

### `stores/` (HIGH)

- One store per report; a shared store only for reference data (countries, statuses).
- State: `filters`, `rows`, `totals`, `status`, `error`. Actions: `setFilters`, `load`, `reset`.
- **URL <-> store sync** lives in one composable (`useUrlSync`) used by every report store.
- No `persist` for report data (parameters live in the URL; data is per actor).

### `access/` (CRITICAL)

- Loads `GET /api/me` once at start and when the actor changes. Holds `actor`
  (`role`, `accountId`), `reports[]`, and per-report allowed `columns[]`.
- Components ask `can('report', id)` / `hasColumn(report, key)` and **only hide or disable UI**.
- Replaces any stub such as `hasPermission() { return true }`.
- Never derive "this user is internal staff" from a role string and branch business behaviour on it.

### `app/` and the actor switcher

- The switcher (internal / merchant / partner + account for merchant, partner) is a **shell component** for
  development and demos. It sets the actor through the API client (header or session call defined by the contract),
  then reloads `access` and the current report. It is visible only when the backend reports a dev mode
  (capability flag), and the current role + account are always shown.
- Turning the switcher into sign-in changes `app/` and `api/` auth only; reports and components do not change.
- Report components must not import the switcher or know which mechanism chose the actor.

## Rules

### R1. No business rules or formulas in the frontend (CRITICAL)

No metric formulas, margin/share/net-revenue math, weighted averages, "Total" or "Average" rows,
"Other" slices, top-N selection, loss-making filters, role-based visibility, or account
identity matching. The UI formats, sorts the rows it was given (only if the server did not),
and renders. If a number looks wrong, fix it in the backend domain (`MetricRegistry`),
not by patching in the view. Allowed: `Intl.NumberFormat`, choosing a colour/sign by value,
unit labels, date display formats.

Old-style offenders: views that call `dto.addFilter('profit', '>', 0)`, compute pie "Other" slices, or build totals
from a row named `'Total'`.

### R2. All report parameters live in the URL (CRITICAL)

Period, grouping, side, filters, sort, visible columns, page: all in `route.query`. Opening the
URL reproduces the report; reload and back/forward work. No report state in localStorage or in
a persisted store. Encode with one codec in `lib/url-codec` (dates ISO, lists comma-separated,
ids not names, unknown params ignored).

### R3. The API contract is the only bridge (CRITICAL)

- Frontend imports nothing from the backend or database folders; types are generated from the OpenAPI file.
- Ids, not names: send `accountId`, never an account name.
- A contract change = change the OpenAPI file first, regenerate types, then the UI.
- Do not call endpoints outside `api/`.

### R4. Capabilities only hide UI (CRITICAL)

A hidden column is a convenience. The server must already omit forbidden data.
Therefore: never fetch "everything" and filter by capability on the client; never hide a
column in the UI and expect that to protect margin data; never ship internal-only fields into
merchant/partner views and drop them in a component. If the UI needs to know "can this actor see
margin", it reads `access`.

### R5. One source of truth per rule (HIGH)

A column label, unit or visibility belongs in `reports/<id>/config.js` or the API response,
not in three views. A route name or URL shape belongs in one `app/router` module.

## Import-boundary sensor (HIGH)

A lint rule on imports is the check. Use ESLint
`no-restricted-imports` (flat config shown; patterns accept gitignore-style globs):

```js
// eslint.config.js (excerpt)
const restrict = (patterns) => ['error', { patterns }];

export default [
  { files: ['src/components/**'], rules: { 'no-restricted-imports': restrict([
      { group: ['@/api/*', '@/stores/*', '@/reports/*', '@/app/*'],
        message: 'components are presentational: props in, events out' }]) } },
  { files: ['src/reports/**'], rules: { 'no-restricted-imports': restrict([
      { group: ['@/api/*', 'axios'], message: 'reports go through stores' },
      { group: ['@/reports/*'], message: 'no imports across reports (use components/ or lib/)' }]) } },
  { files: ['src/stores/**'], rules: { 'no-restricted-imports': restrict([
      { group: ['@/components/*', '@/reports/*', '@/app/*'], message: 'stores do not know the UI' }]) } },
  { files: ['src/api/**'], rules: { 'no-restricted-imports': restrict([
      { group: ['@/components/*', '@/stores/*', '@/reports/*', '@/access/*', 'vue'],
        message: 'api is a plain client' }]) } },
  { files: ['src/**'], ignores: ['src/api/**'], rules: { 'no-restricted-imports': restrict([
      { group: ['axios'], message: 'HTTP only through @/api' }]) } },
];
```

Notes:
- `no-restricted-imports` with `patterns: [{ group, message }]` is core ESLint (ESLint 8.x flat
  config and 9). `eslint-plugin-vue` (v9, Vue 2 config `plugin:vue/recommended`) lints `.vue`
  files with `vue-eslint-parser`; `files` globs must include `**/*.vue`.
- A flat per-folder block does **not** forbid a *relative* import like `../../api/x`; add
  `'../*'` patterns or set `no-restricted-imports` `patterns` for `**/api/**` as well. Prefer the
  `@` alias everywhere and forbid parent-relative imports across folders.
- For richer rules (layer matrix, cycles) `eslint-plugin-boundaries` or `dependency-cruiser` can
  replace this; keep the rule table above as the contract either way.
- Also add a **grep sensor** in CI for forbidden shapes in `src/`: `addFilter(`, raw metric
  expressions (`/ grossAmount`, `* 100`), `hasPermission(`, `$eventBus`. A match fails the build.
- Add a **contract test**: generated types compile against the OpenAPI file; fixtures validate
  against the same schema.

## Testing setup recommendation (if the frontend has no tests yet)

Vue 2.7 + Vite 5 + `@vitejs/plugin-vue2` (if not already installed) -> **Vitest + `@vue/test-utils` v1**.

Facts checked against official sources (see references.md):
- `@vue/test-utils` for Vue 2 is the **1.x line** (npm dist-tag `legacy`, currently 1.3.6); 2.x is
  Vue 3 only. Its docs list Jest, Karma and mochapack as runners and do not mention Vitest or
  Vue 2.7 explicitly, so Vitest + VTU 1 is **supported by practice, not by an official guide**.
  Confirm with a spike before adopting.
- `@vitejs/plugin-vue2` 2.3.x supports `vue ^2.7.0-0` and `vite` 3-7. Vitest reads your
  Vite config and plugins, so the same plugin compiles SFCs in tests.
- Vitest runs in Node: set `environment: 'jsdom'` (install `jsdom`). Choose a Vitest major
  whose peer range includes Vite 5 (2.x or 3.x); check `npm view vitest@<n> peerDependencies`
  before pinning (the newest major may require a newer Vite).
- Pinia: `setActivePinia(createPinia())` for store tests; `@pinia/testing` **0.1.7**
  (peer `pinia >=2.2.6`, works with Pinia 2.3) for components. The Pinia v2 docs, section
  "Unit test components (Vue 2)", show the VTU 1 form:
  `localVue.use(PiniaVuePlugin); mount(C, { localVue, pinia: createTestingPinia() })`.
- Known risk (single community report, unverified): VTU 1 has rough edges with 2.7 Composition API
  and `<script setup>`. If the spike fails there, test Composition components through their
  rendered output and test composables as plain functions inside a tiny host component.

Suggested `vite.config` addition (spike-tested before use):

```js
// vitest.config.mjs
import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vite.config.mjs';
export default mergeConfig(base, defineConfig({
  test: { environment: 'jsdom', globals: true, setupFiles: ['tests/setup.js'], include: ['src/**/*.spec.js'] },
}));
```
(A frontend-only `vite.config` without `laravel-vite-plugin` is cleaner once the frontend is a separate part.)

What to test, in order of value: (1) `lib/` pure functions (url-codec round-trip, formatting);
(2) report stores with the API mocked at the `api/` boundary (status transitions, stale response ignored,
URL sync); (3) one integration test per report: mount `Page.vue` with a testing pinia, assert
columns from config and the empty/error states; (4) the contract test. A role-switch journey in the
real app is not a unit test here: walk it with the `ui-check` skill (no end-to-end suite). Do not test that the UI
computes the right margin: it must not compute it.

## Review Checklist

- [ ] New file is in the folder its job says; imports follow the table
- [ ] No formula, "Total", "Other", top-N, profit filter or role branch in `src/`
- [ ] Every report parameter round-trips through the URL
- [ ] Only `api/` talks HTTP; calls are named-report + params, ids not names
- [ ] Capabilities from `/api/me` only hide UI; nothing relies on hiding for safety
- [ ] Actor switcher untouched by report code
- [ ] New report = new folder (`config.js` + thin page); shared components unchanged
- [ ] OpenAPI file updated first when the contract changes
- [ ] Lint sensor passes; tests for lib/store added

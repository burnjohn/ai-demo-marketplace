---
name: security
description: "Security review and secure coding for a Laravel + ClickHouse backend and Vue SPA, based on OWASP Top 10:2025: injection via ClickHouse query building, mass assignment, validation, policies, CSRF and session for sign-in, secrets. Includes multi-tenant rules: internal-only metrics never reach external roles, tenant scope comes from the server-side actor."
when_to_use: "Reviewing or writing code that handles request input, builds ClickHouse or SQL queries, defines report columns or filters, resolves the actor or role, exports data, touches .env or secrets, adds sign-in, sessions or CORS, or adds a dependency; any change to the access policy, metric registry, actor resolver or a role-impersonation switcher. NOT for where code belongs (architecture skill); NOT for Laravel idioms; NOT for writing the tests themselves."
version: 1.0.0
---

# Security: Laravel + ClickHouse + Vue SPA

Guidance for a backend on Laravel 12, PHP 8.4, MySQL 8 and ClickHouse 24.8, and a Vue 2.7 SPA. Quick
checklists: [checklists.md](checklists.md). Unsafe/safe code pairs: [examples.md](examples.md). Verified
sources: [references.md](references.md).

Paths, class names and requirement IDs below are defaults. The project's AGENTS.md and docs declare the real
ones (where the access policy lives, which metrics are internal-only, which environments allow role
impersonation). Load them first; where they differ from this file, they win.

## Core philosophy: confidence-based review

Trace the data flow before flagging anything. Ask: **can an attacker (or an external-role user) control this
value, and does it reach a sink (SQL, column list, file path, response body)?**

| Confidence | Criteria | Action |
|---|---|---|
| **HIGH** | Vulnerable pattern and input is request-controlled | Report: file, line, exploit, fix |
| **MEDIUM** | Pattern is vulnerable, source unclear | Note for manual verification |
| **LOW** | Theoretical or best-practice deviation | Do not report unless asked |

Do not flag: tests and fixtures, server-controlled values (`config()`, `env()` read in a provider, constants),
framework-mitigated patterns (`{{ }}` in Blade, Eloquent bindings for **values**, Vue `{{ }}` interpolation).

Golden rule: `->where('status', $request->status)` is bound. `->orderBy($request->sort)`,
`new Expression($request->field)` and `whereRaw("... {$request->x}")` are not.

## Multi-tenant rules (these outrank generic OWASP items)

Example setting: a reporting app with an internal operator role and external tenant roles (customers,
partners). The project's AGENTS.md names the roles and the internal-only metrics; the rules below apply to
whatever those are.

### M1. Internal-only metrics never reach external roles

Profit, margin %, share %, internal cost, and **another party's prices** (e.g. a supplier's payout shown to a
customer) are `internal-only`. They must be absent from **every** external-role output: JSON bodies, API
Resource fields, CSV/XLSX exports, error messages, cached payloads, logs shipped to the client, chart data,
the capabilities endpoint (`GET /api/me`), OpenAPI examples.

- Enforcement point: the domain access policy, **before** the query is built. A forbidden column must never
  reach SQL, not "be selected and then stripped". (A later strip step is defense in depth, not the control.)
- **Derived leaks count.** If a customer sees `revenue` and a total that includes `internalCost`, or a
  percentage whose denominator is internal-only, margin is recoverable. Metrics derived from an internal-only
  measure inherit the strictest visibility.
- Sorting and filtering are also oracles: `orderBy=profit` or `filters[profit] > 0` leaks ordering/threshold
  of a hidden metric. Reject, do not ignore.
- **Exports** use the same policy path as the screen: no separate "export all columns" query.
- **Caches:** the cache key must include the actor scope (role + tenant). One shared key across roles is
  a Blocker.
- **Tests:** a feature test per report and per external role that asserts internal-only keys are absent from
  the JSON and from the export. Walk the whole response, not just top-level keys.

### M2. Scope comes from the actor, not from request filters

For external roles the tenant is `Actor::tenantScope()`, set server-side.

- A request that carries `tenantId`, `customerId`, `filters[].field = tenantName` etc. as an external role
  must not widen the scope: ignore or reject it (422/403), never intersect-then-trust.
- The scope condition is added by the policy to **every** query, including drill-downs, comparison periods,
  dictionary lookups and exports. Check subqueries and `UNION`s: each needs the scope.
- Identity is by **id**, never by name. Name-based scoping breaks on rename and can match another tenant that
  shares a name.
- Avoid per-row authorization loops that forget one path: scope in the query, not after fetch.

### M3. A role-impersonation switcher is server-side and demo-only

Demo and staging apps often let a tester "switch role". If the project has one:

- The switcher sends a role/tenant hint (header or cookie). The **server** turns it into an `Actor` via a
  resolver and applies the same access policy as for sign-in.
- It must be **disabled outside the demo environment**: the resolver is bound only when an explicit config flag
  is true, derived from an explicit `APP_ENV=demo` (or a dedicated flag), and it **defaults to false**. Fail
  closed: with the switcher off and no session, the actor is "unauthenticated" and every report returns 401,
  never "internal operator".
- Never default a missing/invalid role header to the most privileged role. Unknown value means 401/422.
- Hiding columns in Vue is UX, not security. A user who edits the request must still get nothing extra.
- Do not trust a client-supplied role header in non-demo envs even if the resolver is accidentally bound:
  add a boot-time assertion that the switcher is off when `APP_ENV` is `production`.
- Log role switches with role, tenant and request id (demo only), never with tokens.

## OWASP Top 10:2025 mapped to this stack

| # | Category | Key risk here |
|---|---|---|
| A01 | Broken Access Control | internal-only metrics to external roles; tenant scope from a filter; missing policy on an endpoint or export |
| A02 | Security Misconfiguration | `APP_DEBUG=true` outside local; role switcher on; open CORS with credentials; ClickHouse HTTP port exposed |
| A03 | Software Supply Chain Failures | Composer/npm packages, Docker base images |
| A04 | Cryptographic Failures | weak `APP_KEY` handling, plaintext passwords, secrets in repo |
| A05 | Injection | ClickHouse expression injection through `columns[]`, `filters[].field`, `orderField`; `whereRaw`/`selectRaw` with request data |
| A06 | Insecure Design | free-form query API instead of named reports; no rate limit on export/login |
| A07 | Authentication Failures | future sign-in: session fixation, no login throttling, enumerable errors |
| A08 | Software or Data Integrity Failures | mass assignment; unsigned or unverified CI artifacts; unserialized cache data |
| A09 | Security Logging & Alerting Failures | no audit of role switches/exports; secrets or row data in logs |
| A10 | Mishandling of Exceptional Conditions | fail-open policy on exception; stack traces and SQL in 500 responses |

## A05. Injection (the main risk in this codebase)

### ClickHouse query building

The full rule set (allowlist then map, per-element validation, operators from an enum, bound values, no second
SQL path) belong in the project's Laravel best-practices skill or docs, if it has one. Do not restate them here. Review-time summary:

- Binding protects **values**, not identifiers or expressions (Laravel docs: never let user input dictate column
  names, including `order by`). Same for ClickHouse identifiers. Sinks to trace: `filters[].field`, `columns[]`,
  `orderField` reaching `new Expression(...)`, `selectRaw`, `whereRaw`.
- Parameterized-query syntax for ClickHouse values: the ClickHouse docs on query parameters (see references.md).
- Defense in depth: the app's ClickHouse user is read-only for report queries (seed and schema use another credential),
  with `max_execution_time` and row caps set on its profile.

### SQL (MySQL) and Eloquent

- Eloquent/Query Builder bind values. `whereRaw`, `selectRaw`, `orderByRaw`, `DB::raw`, `DB::statement` with
  request data in the string are injection; pass bindings (`whereRaw('price > ?', [$x])`).
- Column names from the request go through an allowlist map (`['name' => 'name', 'created' => 'created_at']`).
- `LIKE` values: escape `%` and `_` if the user must not control wildcards.

### XSS, command injection

- Vue: use `{{ }}`; `v-html` only with a sanitized, server-trusted string. Never bind `:href` to
  user-controlled `javascript:` URLs. Tenant names and other labels are user data (renames, imports).
- Blade (only the SPA shell): `{{ }}` not `{!! !!}`.
- Exports: prefix cells that start with `=`, `+`, `-`, `@` (CSV/XLSX formula injection) when values come from
  user-editable names.
- Never `exec`/`shell_exec` with request data.

## A01. Authorization through policies

- **Deny by default.** Every route is behind the actor-resolving middleware; a route without it is a bug.
  Prefer a route group (`Route::middleware([...])->group(...)`) over per-route opt-in.
- **Policy lives in the domain** (the access policy); Laravel `Gate`/`Policy` classes are thin adapters that call
  it. Never two rule sets. Laravel mechanisms: `Gate::authorize()`, `$this->authorize()`, `can:`
  middleware, policy classes registered by convention (see references).
- **Authorize the resource, not just the route.** Having an external role is not enough; the tenant must be the
  actor's tenant (IDOR). Applies to tenant detail, drill-down and export ids.
- **Fail closed.** If the policy throws, the response is 403/500 without data. A `catch` that returns the
  unfiltered result is a Blocker (A10).
- **Capabilities endpoint** (`GET /api/me`): returns what the actor may do; it must be computed from the same
  policy, not a static list per role.
- Test both **horizontal** (tenant A requests tenant B's record: `404`) and **vertical** (external role requests an internal report: `403`) access; follow the project's status-code conventions.

## A08. Mass assignment and validation

- Every Eloquent model declares `$fillable` (allowlist). Avoid `$guarded = []` and `Model::unguard()`.
  Consider `Model::preventSilentlyDiscardingAttributes()` in non-production so a dropped field throws.
- Never `Model::create($request->all())` or `->update($request->all())`. Use `$request->validated()` or
  explicit fields, and **never fill** `role`, `tenant_id`, `is_admin`, status or priority from a
  request unless that field is the point of the endpoint and policy allows it.
- **Validation is server-side and strict:** Form Requests (or `$request->validate()`), `in:` lists,
  `array`/`list` with per-item rules (`columns.*`, `filters.*.field`, `filters.*.operator`), `integer|min|max`,
  `date_format`, `Rule::enum`. Prefer rules that list the allowed values over `string`. Use `validated()`/
  `safe()` data only.
- `authorize()` in a Form Request must not just `return true` for an endpoint that needs a policy (a stub that always returns true is fine for an open sandbox, not for a product).
- Response shaping: API Resources with an explicit field list; never `return $model` or `->toArray()` of an
  entity that may contain hidden fields. `$hidden` on models is a fallback, not the allowlist.

## A07. Sign-in, session and CSRF

If the API is mounted as stateless JSON with no CSRF and no authentication (a sandbox or prototype), the
following applies as soon as sign-in arrives:

- **First-party SPA: cookie session via Sanctum SPA auth**, not tokens in `localStorage`. Needs same top-level
  domain, `statefulApi()`, `supports_credentials`, `withCredentials`/`withXSRFToken` on the HTTP client,
  `GET /sanctum/csrf-cookie` before login (see references).
- **CSRF:** state-changing routes (`POST/PUT/PATCH/DELETE`) need `ValidateCsrfToken` (in the `web` group). In an
  SPA the `XSRF-TOKEN` cookie is echoed in `X-XSRF-TOKEN`. Do not exclude routes from CSRF to "make the SPA
  work". `POST` report endpoints (`/api/v1/reports/{name}`) that are state-free reads but still need
  CSRF once they carry a cookie session, or must use a `GET`/non-cookie scheme deliberately.
- **Session:** regenerate the id on login, invalidate on logout, `SESSION_SECURE_COOKIE=true`,
  `SESSION_SAME_SITE=lax` (or `strict`), `http_only` on, short idle lifetime, `SESSION_DRIVER=database|redis`
  in a real environment (a local sandbox may use `file`).
- **Passwords:** `Hash::make` (bcrypt/argon2 via config), never `md5/sha1`; seeded demo accounts have distinct
  non-default passwords from `.env`, never committed.
- **Login:** `RateLimiter`/`throttle` on the login route; one generic error for unknown user and bad password.
- **CORS:** explicit origin list with credentials; never `*` with `supports_credentials`.
- A role switcher and sign-in are **mutually exclusive by binding**; do not run both resolvers at once.

## A02 / A04. Configuration and secrets

- `.env` is never committed; `.env.example` holds placeholders only. If `.env.example` ships sample
  credentials (e.g. `app` / `secret`), they are acceptable for a local sandbox only, never for any shared host. Check
  `git ls-files | grep -E '^\.env$'` before commit.
- `APP_DEBUG=false` and `APP_ENV=production` outside local/demo; debug pages leak env and SQL.
- Read secrets via `config()` backed by `env()` **only inside `config/*.php`**; `env()` elsewhere returns
  `null` once config is cached.
- `APP_KEY`: generated per environment (`php artisan key:generate`), never shared, never in an image layer.
- Database users: MySQL app user with schema-scoped rights; ClickHouse app user **read-only** for reports.
  Do not expose `3306`, `8123`/`9000` beyond localhost. Docker ports bind to `127.0.0.1` if the host is shared.
- Frontend: `VITE_*` variables are **public in the bundle**. No secrets there.
- Secret patterns to grep before commit: `AKIA[0-9A-Z]{16}`, `-----BEGIN .* PRIVATE KEY-----`,
  `gh[ps]_[A-Za-z0-9]{36,}`, `(secret|password|token|key)\s*[:=]\s*['"][^'"]{8,}`.

## A03. Supply chain

`composer audit` and `npm audit` in CI; commit `composer.lock` and `package-lock.json`; pin base images by tag;
review new packages (maintainer, activity, what they touch: network, fs, env). Packages that build SQL
(ClickHouse query-builder packages) deserve a look at how they treat identifiers before relying on them.

## A09 / A10. Logging and failure

- Log: login success/failure, role switches (demo), exports (actor, report, row count), 403s, 5xx.
- Never log: passwords, session ids, `Authorization`, full request bodies, result rows of an external role.
- Production error responses are generic JSON (`shouldRenderJsonWhen` is set for `api/*`); no SQL, no
  stack, no ClickHouse error text to the client. Map ClickHouse driver exceptions to a generic 500/422.
- Exceptions inside policy/resolver code deny, never allow.

## Review process

1. Classify the change: input handling, query building, access, auth/session, export, config, dependency.
2. Load only the matching sections above and the relevant checklist.
3. Trace the source to the sink; check upstream controls (Form Request, policy, allowlist).
4. Check the multi-tenant rules M1-M3 for any change touching reports, exports or actors.
5. Report HIGH confidence with file:line, exploit, fix; list MEDIUM as items to verify.

## Severity

| Severity | Criteria | Examples here |
|---|---|---|
| **CRITICAL** | Direct exploit or internal-only data to an external role | field name from `filters[]` reaches `Expression`; external-role response contains `profit`; switcher active in production |
| **HIGH** | Exploitable with conditions | tenant id taken from a request filter; cache key shared across roles; `$guarded = []` on a model fed by `$request->all()` |
| **MEDIUM** | Limited impact | no rate limit on export; verbose errors; missing per-item validation |
| **LOW** | Defense in depth | no audit log of exports; missing `preventSilentlyDiscardingAttributes` |

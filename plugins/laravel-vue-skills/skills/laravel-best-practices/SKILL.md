---
name: laravel-best-practices
description: "Laravel 12 + PHP 8.4 conventions for a backend - strict types, readonly DTOs and enums, FormRequest validation, thin controllers, API Resources, constructor injection, config over env(), Eloquent only in infrastructure, safe query building (no client strings in raw SQL), Pint and Larastan (baseline only shrinks), N+1 and chunking."
when_to_use: "Writing or reviewing PHP in a Laravel app - a controller, FormRequest, DTO, enum, service, repository, Eloquent model, artisan command, ClickHouse query or config value; adding a validation rule; wiring a dependency; touching phpstan-baseline.neon; or the user asks how Laravel code should look in this project. NOT for layer boundaries and what belongs in which ring - that is onion-architecture; NOT for writing tests - that is phpunit-testing."
version: 1.0.0
---

# Laravel 12 + PHP 8.4 conventions

Stack assumed: Laravel 12, PHP 8.4, Pint, Larastan level 5 with `phpstan-baseline.neon`, MySQL (reference data),
ClickHouse (statistics). The target backend is an onion architecture (see
[onion-architecture](../onion-architecture/SKILL.md)): domain and application code do not know Laravel. Everything
below is about **new code**.

> **Old code - don't copy.** Where older code in a project broke a rule below, it is described as an "old-style
> smell". These are warnings for what you write next to it, not a refactor backlog. Do not "fix" old files as a side
> effect of an unrelated change.

Longer before/after code: [examples.md](examples.md). Sources: [references.md](references.md). Access rules (which
role may see which metric) belong to the project's security guidelines; the AGENTS.md lists where they live.

## Severity Levels

- **CRITICAL** — security hole or wrong numbers
- **HIGH** — breaks the architecture or hides bugs
- **MEDIUM** — consistency and maintainability

---

## 1. Never put client strings into SQL expressions (CRITICAL)

Values are bound or escaped by the builder. **Identifiers and expressions are not.** A field name, column,
order field or function name from the request is code, not data.

Old-style smells (the real risk):

- A query-builder `where('someString', ...)` that falls back to `new Expression($column)` when the name is not in the
  column map. `Expression` is raw SQL.
- A column-mapping helper that sanitises only the alias; words not in the map pass through into the expression
  unchanged.
- A `select()` that sends every mapped column through `new Expression(...)`.
- A request that validates `columns` only as `array|required` and `filters.*.field` only as `string`, so nothing
  limits them to known names before they reach `select()` and `where()`.
- Values interpolated into `whereRaw` (`Str::wrap` around unescaped strings, `"'$item'"`, an unquoted `$value`). A
  quote in the value ends the string literal.
- `ALTER TABLE $table DELETE` built by interpolation (the table name is internal today; keep it that way).

Rules for new code:

1. **Whitelist, then map.** The client sends a metric/dimension *key*; the server owns a registry
   `key → SQL expression`. Unknown key → HTTP 422, never "pass through".
2. Validate keys with `Rule::in(array_keys($registry))` or a backed enum (`Rule::enum(...)`), per element:
   `'columns.*' => ['string', Rule::in($allowed)]`.
3. Operators come from an enum or `in:` list, never from `$request->input()` directly.
4. Values go through bindings (`where($col, $op, $value)`, `whereIn`) — never `"... '$value' ..."`. If the
   ClickHouse builder cannot bind it, escape through the driver's API, and add a test with `'` and `\` in the value.
5. `whereRaw` / `selectRaw` / `DB::raw` accept **only literals and registry-owned expressions**.
6. The access policy runs before the query is built, so a forbidden column never reaches SQL.

```php
// Good: the request names a metric, the registry owns the SQL
$expression = $this->metrics->expressionFor(MetricKey::from($key)); // throws on unknown key
```

## 2. `declare(strict_types=1);` in every new PHP file (HIGH)

PHP applies strict mode per file, to calls made *from* that file. Without it `'10'` silently becomes `10`.

Old-style smell: most files omit it. Consequence: a DTO that assigns `$params['comparison'] ?? 0` (int `0`) to a
`bool` property only works through coercion.

Pint does not add it with the default preset. Add `declare_strict_types` to `pint.json` when the team agrees,
and until then add it by hand. Tests also get it (see phpunit-testing).

## 3. Readonly DTOs, value objects, enums (HIGH)

- DTOs and value objects: `final readonly class` (readonly classes need PHP 8.2+; we are on 8.4), constructor
  promotion, no setters. They are built once and never mutated.
- Money, Period, Granularity, MetricKey, Role: value objects or backed enums, not strings and floats.
- Enums for closed sets, with `from`/`tryFrom` at the boundary. Domain enums have no Laravel imports.
- Property hooks and asymmetric visibility (`public private(set)`) are PHP 8.4 features; use them only where a
  readonly class does not fit. Do not invent hook-heavy models.

Old-style smell: a 400-line mutable DTO bag with ~40 getters and setters, `Carbon::parse(null)` silently meaning "now",
and `perPage` with three different defaults; a DTO base class that fills objects by reflection and setter name.
Prefer a plain readonly class with a named constructor:

```php
final readonly class ReportQuery
{
    /** @param list<MetricKey> $metrics */
    public function __construct(
        public ReportName $report,
        public Period $period,
        public array $metrics,
        public Granularity $granularity = Granularity::Month,
    ) {}
}
```

## 4. Validate in a FormRequest, map once to a DTO (HIGH)

- One FormRequest per endpoint; `authorize()` reflects real access rules, not a blanket `true`.
- Use `$request->validated()` or `$request->safe()`; never `$request->all()` / `input()` for fields you did not validate.
- Constrain every field: type, length, `Rule::in`, `Rule::enum`, array element rules (`columns.*`).
- Conversion to a DTO lives in one place (`toDto()` on the request or a named constructor), not in the controller.
- Role and account come from the actor, never from a request filter.

Old-style smell: `authorize()` returning `true` on an endpoint that has real access rules; `rules()` declared `static`
(the framework's contract is an instance method); `orderDirection`, `downloadFileFormat`, `dateGroup` accepted as bare
`string` where an enum fits.

## 5. Thin controllers (HIGH)

Request in, one use case, Resource out: see [onion-architecture](../onion-architecture/SKILL.md) "Controllers call
use cases only". Old-style smell: a controller that repeats DTO → service → transformer in every action and wires
`Excel::download` into the controller.

## 6. API Resources for responses (MEDIUM)

Return `JsonResource` / `ResourceCollection`, not raw models, paginators or arrays. A Resource is the one place
that decides which fields leave the server, which is where role-based filtering of the *shape* belongs
(`$this->when(...)`, `whenLoaded`). A Resource is not the control for internal-only metrics: the query must
never fetch them.

Old-style smell: returning the paginator of Eloquent models with their relations as-is, or `response()->json($paginator)`.

## 7. Container and constructor injection (HIGH)

Ports, bindings and "no `new`/facades in domain or application": see
[onion-architecture](../onion-architecture/SKILL.md) "Ports and adapters". Laravel specifics: mark injected members
`private readonly`; facades are fine in infrastructure, presentation glue and artisan commands.

Old-style smell: resolving `DB::connection('clickhouse')` in a constructor; injecting a concrete class as a `public`
(not `private readonly`) property.

## 8. Config, not `env()` (HIGH)

`env()` only inside `config/*.php`. Elsewhere call `config('clickhouse.timeout_query')`, or the typed
`Config::string()/integer()/boolean()` (they throw on a type mismatch, which Larastan also likes).
After `config:cache` the `.env` file is not loaded and `env()` outside config returns only real environment
variables. Keep every `env()` call in `config/`.
Feature flags such as a local-only debug actor resolver are config keys, not `env('APP_ENV') === ...`
checks in code.

## 9. Eloquent models (HIGH)

Eloquent stays in Infrastructure and repositories return domain objects: see
[onion-architecture](../onion-architecture/SKILL.md) "Eloquent and ClickHouse stay in Infrastructure". Laravel
specifics:

- `$fillable` (not `$guarded = []`), `casts()` with enum casts, `@property` docblocks for Larastan.
- `with('x:id,name')` for columns, `preventLazyLoading` outside production (section 13).

## 10. Errors (MEDIUM)

- Domain/application errors are typed exceptions (`UnknownMetric`, `AccessDenied`), mapped to HTTP codes in
  one place (exception handler in `bootstrap/app.php` or render callbacks), not caught in controllers.
- Validation errors are 422 by the framework. Unknown field → 422. Forbidden metric → 403 or 422 as
  the spec says, never a silently empty column.
- Do not swallow with `catch (\Throwable) {}`. Log with context (`Log::warning('...', ['report' => $name])`),
  never with the SQL containing user values or secrets.
- `JSON_THROW_ON_ERROR` on every `json_decode/json_encode` .

## 11. Pint and Larastan (HIGH)

- Pint: the project's lint command (for example `make lint`) fixes, CI runs `vendor/bin/pint --test`. Run it before declaring a task done; do not
  hand-format against it.
- Larastan level 5 over the application source (`phpstan.neon`). New code must be clean **without** touching
  the baseline.
- **The baseline only shrinks.** Never run `--generate-baseline` to make a new error disappear, never add an
  `ignoreErrors` entry or `@phpstan-ignore-line` for new code. If a file leaves the baseline (you fixed its
  errors), delete its entries. Reviewers should reject a diff that grows `phpstan-baseline.neon`.
- Add generics docblocks (`@param list<string>`, `Collection<int, X>`) instead of `mixed`. Target: higher level
  for new directories as the codebase moves.

Old-style smell: a `// @phpstan-ignore-line` plus a baseline with many entries for one file hides a real mismatch
between two client classes.

## 12. Artisan commands (MEDIUM)

- Thin: parse input, call a use case/service, print, return `self::SUCCESS` / `self::FAILURE`.
- Constructor or `handle()` injection; no business logic in `handle()`.
- Destructive commands (`--fresh`) must refuse outside local/dev (`app()->environment(...)`) and say so.
- When the project keeps an OpenAPI file, change it in the same commit as the routes.

## 13. Performance (MEDIUM)

- **N+1:** `with()` on Eloquent; check with `preventLazyLoading` in non-production.
- **Constrained eager loads:** when you limit columns in `with(['posts' => fn ($q) => $q->select('id', 'user_id', 'title')])`
  or `with('author:id,name')`, keep every key Eloquent matches on: the related model's primary key and the foreign
  key (parent key for `belongsTo`, child foreign key for `hasMany`). A missing key silently returns empty relations.
- **Counts:** `withCount('comments')` (or a constrained alias) instead of loading models to call `->count()`.
- **Large sets:** `chunkById()` when you update or delete rows while iterating (plain `chunk()` pages by offset, so
  positions shift as rows change), `lazy()` for streaming with relations, `lazyById()` for streaming while
  mutating; `cursor()` is one query and hydrates one model at a time but cannot eager load (and some drivers still buffer).
  For ClickHouse use the streaming reader (the builder's streaming generator), not `get()` + `LIMIT/OFFSET` loops.
- **Indexes:** add them for measured, frequent query patterns, not because a column appears in `WHERE`. Check
  selectivity, write cost, existing indexes (a foreign key may already have one) and the query plan on production-like
  data; confirm the column order of a composite index (for example `['status', 'created_at']` for
  `WHERE status = ? ORDER BY created_at`).
- **Deterministic order:** a query without `ORDER BY` has undefined row order. For pagination add a unique
  tie-breaker (`orderByDesc('created_at')->orderByDesc('id')`), otherwise pages can repeat or skip rows.
- **Races:** `Cache::lock($key, $seconds)->block(...)` for cross-process mutual exclusion (the store must support
  locks; set the lease longer than the callback can run, or a second process enters while the first still works).
  `lockForUpdate()` locks selected rows and only works inside `DB::transaction()`. They solve different problems.
- **Pagination:** a hard cap on `perPage` in validation (`max:`). An old-style default of 300 000 rows per page is a smell.
- **Cache:** the key must contain **every** input that changes the result. Old-style smell: a cache key hashed from
  `toArray()` that omits `page`, `perPage`, `dateGroup`, `timezone`, `options`, so two different pages share one cache
  entry.
- Streaming a long response: `set_time_limit(0)` is a smell; prefer a queued export.
- Agree a latency budget for reports (for example under 2 s p95 on a 14-month seed) and measure before optimising.

## Quick review checklist

- [ ] No request string reaches `Expression`, `whereRaw`, `selectRaw`, `orderBy` unless whitelisted
- [ ] `declare(strict_types=1);`, `final`, `readonly` where possible
- [ ] FormRequest with element-level rules; actor/account not taken from request
- [ ] Controller, injection and Eloquent placement: see onion-architecture review checklist
- [ ] No `env()` outside `config/`
- [ ] Lint and static analysis green; `phpstan-baseline.neon` did not grow
- [ ] Test added for the new rule (see phpunit-testing)

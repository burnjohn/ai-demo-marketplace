---
name: onion-architecture
description: "Onion architecture for a Laravel backend: Domain, Application, Infrastructure, Presentation; dependencies point inward; ports live in Domain and are bound in a ServiceProvider; Eloquent and ClickHouse only in Infrastructure; controllers call use cases only; Deptrac enforces it."
when_to_use: "Adding or changing anything under the backend source root (a use case, port, repository, ClickHouse store, controller, DTO, ActorResolver, AccessPolicy, MetricRegistry); deciding which layer code belongs in; binding a port in a ServiceProvider; writing or fixing deptrac.yaml; reviewing a diff for layering violations. NOT for Laravel idioms (validation, queues, Eloquent syntax) - that is laravel-best-practices; NOT for ClickHouse SQL or table design - that is clickhouse-best-practices; NOT for Vue structure - that is frontend-architecture."
version: 1.0.0
---

# Onion Architecture for a Laravel backend

The project's architecture document (its AGENTS.md lists where it lives) is the source of truth for the layers.
This skill turns the usual onion rules into checks you can apply while writing code. If the two disagree, the
project document wins; fix this skill's local copy.

Applies to the backend source root (the examples use `src/` with the namespace root `Reporting\`; use whatever
`composer.json` maps and keep the four second-level names exactly). The "Common smells" table at the end lists
what old-style Laravel code tends to look like, so you can recognise it and not copy it.

Companions: [laravel-best-practices](../laravel-best-practices/SKILL.md) (framework idioms),
[clickhouse-best-practices](../clickhouse-best-practices/SKILL.md) (SQL, schema),
[mysql-table-design](../mysql-table-design/SKILL.md), [phpunit-testing](../phpunit-testing/SKILL.md).
Worked examples: [examples.md](examples.md).

## Severity levels

| Level | Meaning | Examples |
|---|---|---|
| **Blocker** | Breaks the dependency rule or leaks internal-only data | `Domain` imports `Illuminate\*`; controller runs a query; a use case skips `AccessPolicy` |
| **Major** | Logic in the wrong layer, even if imports are legal | a formula in a controller; an SQL fragment in a use case |
| **Minor** | Naming, placement inside a layer | a DTO in `Domain` that is only an HTTP shape |

## The four layers

```
Presentation ─┐
              ├──► Application ──► Domain
Infrastructure┘         ▲             ▲
      └─────────────────┴─────────────┘   (Infrastructure implements Domain ports)
```

Every arrow is a "may use" arrow. Nothing points outward. Domain knows nothing; Application knows Domain;
Infrastructure and Presentation know Application and Domain-through-Application (see rule table).

| Layer | Path | Holds | May depend on | Must not |
|---|---|---|---|---|
| **Domain** | `src/Domain` | Entities (`Account`, `Order`), value objects (`Money`, `Period`, `Granularity`), `Metric`, `MetricRegistry`, `ReportDefinition`, `Actor`, `Role`, `AccessPolicy`, **ports** (interfaces), domain exceptions | PHP standard library only | Use `Illuminate\*`, Eloquent, SQL, HTTP, `config()`, facades, `now()` |
| **Application** | `src/Application` | Use cases (`RunReport`, `ExportReport`, `LinkAccounts`, `GetCurrentActor`), input/output DTOs | Domain | Know HTTP, Eloquent, ClickHouse, Laravel facades |
| **Infrastructure** | `src/Infrastructure` | Port implementations: `ClickHouseStatisticsStore`, Eloquent repositories, `HeaderActorResolver`, `SessionActorResolver`, CSV/XLSX writers, cache decorators, the ServiceProvider | Domain, Application, framework, drivers | Hold business rules (what may be seen, how a metric is computed) |
| **Presentation** | `src/Presentation/Http` | Controllers, Form Requests, API Resources, middleware, routes | Application, framework | Call Infrastructure, Eloquent or a database; import Domain entities for logic |

## The dependency rule

1. **Inward only.** A class may reference only its own layer and layers inside it.
2. **The inside defines the contract, the outside implements it.** The domain says "I need a
   `StatisticsStore`"; Infrastructure provides `ClickHouseStatisticsStore`.
3. **Framework is the outside.** `Illuminate\*`, `Tinderbox\ClickhouseBuilder\*`, `ClickHouseDB\*`,
   `Maatwebsite\Excel\*` are allowed in Infrastructure and (framework only) Presentation. Never inward of that.
4. **No layer reaches over another.** Presentation never skips Application to talk to Infrastructure;
   Application never skips a port to talk to a driver.
5. **Data crosses boundaries as DTOs or value objects,** never as Eloquent models, Request objects,
   ClickHouse `Statement`s or arrays shaped by a table.

Check it with Deptrac, not by eye (see [Enforcement](#enforcement-deptrac)).

## Ports and adapters

A **port** is an interface in `Domain`, named for what the domain needs, not for the technology:

```php
namespace Reporting\Domain\Reporting;

interface StatisticsStore
{
    public function run(ReportQuery $query): ReportResult;   // query is already scoped by AccessPolicy
}
```

Good port names: `StatisticsStore`, `AccountRepository`, `ActorResolver`, `ReportExporter`, `Clock`.
Bad: `ClickHouseService`, `EloquentAccountRepo`, `IBuilder`.

An **adapter** is the Infrastructure class that implements it (`ClickHouseStatisticsStore implements
StatisticsStore`). Rules:

- A port method takes and returns domain types (entities, value objects, `ReportQuery`, `ReportResult`).
- A port never exposes a driver type (`Statement`, `Builder`, `Collection`, `Model`).
- One adapter per technology. The second implementation (a fake for tests, `SessionActorResolver` next to
  `HeaderActorResolver`) proves the port is real.
- Repositories speak the domain: `findById(AccountId): ?Account`, not `where('id', ...)->first()`.

### Binding in a ServiceProvider

The ServiceProvider is the **composition root**: the one place that knows both sides. Put it in
`src/Infrastructure/Providers/ReportingServiceProvider.php`, register it in `bootstrap/providers.php`.

```php
final class ReportingServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(StatisticsStore::class, ClickHouseStatisticsStore::class);
        $this->app->bind(AccountRepository::class, EloquentAccountRepository::class);
        $this->app->singleton(MetricRegistry::class, fn () => MetricRegistry::default());

        // Switching how the actor is resolved is ONE binding, chosen by config, not by `if` in business code.
        $this->app->bind(ActorResolver::class, fn ($app) => $app['config']['reporting.header_actor']
            ? $app->make(HeaderActorResolver::class)
            : $app->make(SessionActorResolver::class));
    }
}
```

Rules for the container:

- Type-hint **interfaces** in use-case constructors. Never `app()`, `resolve()`, `Container::getInstance()` or
  facades in Domain or Application.
- No service locator: a class that receives `Container` or `Application` is wrong.
- `config()` is read **only** in the provider (and Infrastructure). Pass values on as constructor arguments.
- Tests swap a binding (`$this->app->bind(StatisticsStore::class, FakeStatisticsStore::class)`) or build
  the use case by hand with fakes; no Mockery of the container.

## Eloquent and ClickHouse stay in Infrastructure

- **Eloquent models** are persistence details: `src/Infrastructure/Persistence/Models/*`. They do not extend or
  get returned from Domain/Application. The repository maps `Model` to an `Account` entity and back.
- **ClickHouse** (builder, client, SQL, dictionaries, `dictGet`) lives only in `src/Infrastructure/ClickHouse`.
  The store **compiles** domain metrics to SQL; it does not decide which metrics are allowed.
- **No query building outside Infrastructure:** no `DB::`, `Model::query()`, `->where(`, `selectRaw` in Domain,
  Application or Presentation.
- **Table and column names are an Infrastructure secret.** Domain knows `grossAmount`, not `gross_amount` or
  `order_events.event_date`.
- Schema, views and dictionaries belong to `database/`; Infrastructure depends on them, never creates them.

## Controllers call use cases only

A controller does five things and nothing else:

1. Receive a validated Form Request (shape, types, `in:` allowlists; no business rules).
2. Build an Application input DTO from it.
3. Call **one** use case.
4. Map the output DTO to an API Resource / response.
5. Return it.

Forbidden in a controller: `Model::`, `DB::`, `Gate::` for business decisions, `if ($role === 'merchant')`,
metric formulas, SQL, calling a repository or an adapter directly, building the `Actor`.

Use cases are single-purpose classes with one public method (`__invoke` or `handle`). One use case = one
transaction boundary = one thing a user can ask for.

## DTOs across boundaries

| Boundary | Carrier | Lives in |
|---|---|---|
| HTTP to Application | `RunReportInput` (named report, dimensions, metrics, period, filters) | `Application/<Context>/` |
| Application to HTTP | `RunReportOutput` (rows, totals, allowed columns) | `Application/<Context>/` |
| Application to Domain | entities, value objects (`Period`, `Money`), `ReportQuery` | `Domain` |
| Domain port to adapter | the same domain types | `Domain` |

Rules: `final readonly class`, constructor-promoted public properties, no behavior beyond validation of
invariants; no Eloquent models, no `Request`, no `JsonResource` inside. Mapping to JSON happens in a Presentation
Resource, never in the DTO (`toArray()` for HTTP shape is a smell).

## Where access policy and metric registry live

- **`MetricRegistry`, `Metric`, `ReportDefinition`: Domain.** A metric is defined once: expression over base
  measures, unit, aggregation, weighting, and visibility class (`public`, `own-account`, `internal-only`). The
  registry is pure PHP with no SQL. Infrastructure maps base measures to columns and compiles expressions.
- **`Actor`, `Role`, `AccessPolicy`: Domain.** `AccessPolicy::authorize(Actor, ReportRequest): ReportQuery`
  scopes to the actor's account and removes or rejects metrics the role may not see. It is pure and
  unit-testable without Laravel.
- **Order inside `RunReport`:** resolve actor, `AccessPolicy` produces the permitted query, **then** the store
  builds SQL. A forbidden metric never reaches the query builder.
- **`ActorResolver`: port in Domain, adapters in Infrastructure/Auth** (`HeaderActorResolver`,
  `SessionActorResolver`). Swapping the resolution strategy changes one binding.
- **Laravel Gates/Policies** may exist as a thin Presentation convenience (`can:` middleware for "is signed in
  as internal staff"), but they delegate to the domain `AccessPolicy`; they are never a second source of truth.
- Role rules and internal-only data rules (scope always comes from the `Actor`, a debug actor resolver is off outside
  local environments) belong to the project's security guidelines; this skill only says where the code lives.

## Where does this code go?

| Code | Layer | Location |
|---|---|---|
| Formula for margin, net revenue, share | Domain | `Domain/Reporting/Metric*` (registry) |
| "A merchant may not see `margin`" | Domain | `Domain/Access/AccessPolicy` |
| Weighted totals, "Other" slice rule | Domain | `Domain/Reporting/ReportResult` |
| `Money`, `Period`, `Granularity` | Domain | `Domain/Shared` |
| Interface for stats, accounts, actor, clock | Domain | next to the concept (`Domain/Reporting/StatisticsStore`) |
| Orchestration: resolve actor, authorize, run, export | Application | `Application/Reporting/RunReport` |
| Input/output shapes of a use case | Application | `Application/<Context>` |
| Merge two accounts, suggest matches | Application (rules in Domain) | `Application/Account/*` |
| SQL, `dictGet`, ClickHouse builder, `FORMAT` | Infrastructure | `Infrastructure/ClickHouse` |
| Eloquent model, migration-facing mapping, repository | Infrastructure | `Infrastructure/Persistence` |
| Read a header / session to build `Actor` | Infrastructure | `Infrastructure/Auth` |
| CSV/XLSX writing (Maatwebsite) | Infrastructure | `Infrastructure/Export` |
| Cache around a store | Infrastructure | decorator class bound in the provider |
| Port to adapter binding, `config('reporting.*')` | Infrastructure | `Infrastructure/Providers` |
| Route, controller, Form Request, API Resource | Presentation | `Presentation/Http` |
| Actor header/cookie middleware (calls `GetCurrentActor`) | Presentation | `Presentation/Http/Middleware` |
| Request shape validation (`in:`, `date`, `array`) | Presentation | Form Request |
| Business validation ("report allows this dimension") | Domain | `ReportDefinition` |
| DB transaction around a use case | Port in Domain, adapter in Infrastructure | `Transactor` |
| Reference data schema, views, seed | not backend code | the project's database folder |

If a row is missing, ask in order: does it need Laravel or a driver (Infrastructure/Presentation)? Does it
orchestrate (Application)? Otherwise it is a rule (Domain).

## Enforcement: Deptrac

> Config keys and collector syntax change between Deptrac versions. Check the snippets below against the version you
> install before copying them, and fix this section if the tool rejects anything.

Install: `composer require --dev deptrac/deptrac`. Config reference: <https://deptrac.github.io/deptrac/configuration>,
collectors: <https://deptrac.github.io/deptrac/collectors>, baseline: <https://deptrac.github.io/deptrac/formatters>.
Syntax below follows those pages (top-level `deptrac:` key, `layers`, `ruleset`, `imports`).

`deptrac.yaml` (run from the backend root; example, verify against your Deptrac version):

```yaml
deptrac:
  paths:
    - ./src
  exclude_files:
    - '#.*Test\.php$#'
  layers:
    # --- our layers ---
    - name: Domain
      collectors:
        - { type: directory, value: src/Domain/.* }
    - name: Application
      collectors:
        - { type: directory, value: src/Application/.* }
    - name: Infrastructure
      collectors:
        - { type: directory, value: src/Infrastructure/.* }
    - name: Presentation
      collectors:
        - { type: directory, value: src/Presentation/.* }
    # --- outside world: named so that depending on it is visible ---
    - name: Framework
      collectors:
        - { type: classLike, value: ^Illuminate\\.* }
        - { type: classLike, value: ^Symfony\\.* }
        - { type: classLike, value: ^Laravel\\.* }
    - name: Drivers
      collectors:
        - { type: classLike, value: ^Tinderbox\\.* }
        - { type: classLike, value: ^ClickHouseDB\\.* }
        - { type: classLike, value: ^Maatwebsite\\.* }
  ruleset:
    Domain: ~                                  # depends on nothing
    Application: [Domain]
    Infrastructure: [Domain, Application, Framework, Drivers]
    Presentation: [Application, Framework]

imports:
  - deptrac.baseline.yaml                      # generated; see below
```

Notes:
- `ruleset` lists what each layer **may** use; anything not listed is a violation. `Domain: ~` means nothing,
  so `use Illuminate\Support\Collection;` in Domain fails the build.
- PHP internal classes (`DateTimeImmutable`, `InvalidArgumentException`) are ignored by default
  (`ignore_uncovered_internal_classes: true`).
- A class under `src/` that matches no layer is uncovered and silently ignored. Keep `src/` limited to the four
  folders so nothing falls outside.
- `deptrac.baseline.yaml` must exist (even empty: `deptrac: { skip_violations: {} }`) or the import fails.

Run: `vendor/bin/deptrac analyse`. Add it next to Pint/PHPStan in the CI stage and to the Makefile (`make arch`).

### Baseline: it only shrinks

The baseline records violations that exist today so CI can be green while new ones fail.

```bash
# regenerate (writes ./deptrac.baseline.yaml with a skip_violations section)
vendor/bin/deptrac analyse --formatter=baseline
```

Workflow:

1. **New code never goes into the baseline.** If `analyse` fails on your change, fix the code.
2. **Fixed a baselined violation?** Regenerate the baseline and commit it in the same PR. The diff must only
   delete lines.
3. **Guard in CI** : fail if the baseline has more entries than on the target branch.
   Count lines of the file now against the same file on the base branch; a diff of added lines would also fire on a
   rewrite that removes more than it adds.
   ```bash
   BASE="${BASE_BRANCH:-main}"                 # GitHub Actions: ${{ github.base_ref }}
   git fetch --no-tags origin "$BASE"          # shallow clones lack the base ref
   F=deptrac.baseline.yaml
   now=$(wc -l < "$F")
   was=$(git show "origin/$BASE:$F" 2>/dev/null | wc -l)   # 0 if the file is new on this branch
   [ "$now" -le "$was" ] || { echo "Deptrac baseline grew: $was -> $now lines"; exit 1; }
   ```
   Adapt for GitLab CI: set `BASE_BRANCH="$CI_MERGE_REQUEST_TARGET_BRANCH_NAME"` (merge request pipelines only; on
   other pipelines use `$CI_DEFAULT_BRANCH`), keep the `git fetch` line (GitLab clones are shallow by default,
   `GIT_DEPTH`), and run it in the same stage as `deptrac analyse`. Line count is a proxy for entry count: after the
   first real baseline is generated, check that its format makes one violation roughly one line, or count entries instead.
   If the file is new on the branch (first baseline), the guard fails by design; commit the first baseline in a PR that
   skips this step.
4. Never "refresh" the baseline to make a red build green. That is a Blocker in review.
5. The baseline is the backlog; fix opportunistically when touching the file, do not sweep.

## Review checklist

- [ ] Imports in `Domain/` contain no `Illuminate`, `Eloquent`, `DB`, `config`, `now()`; no static calls.
- [ ] Every new dependency of a use case is an interface from Domain.
- [ ] Every new port has a binding in the provider and a fake for tests.
- [ ] No `Model`, `Request`, `Statement`, `Collection` crosses a port or a use case boundary.
- [ ] Controllers: Form Request in, DTO to a single use case, Resource out.
- [ ] `AccessPolicy` runs before the store; scope comes from `Actor`.
- [ ] Metric formulas appear once, in `MetricRegistry`.
- [ ] `deptrac analyse` passes and the baseline did not grow.

## Common smells: don't copy

Old-style Laravel code tends to look like this. When you touch it, move the logic to the ring on the right and treat
the old file as a behavioural reference (and as input for golden snapshots).

| Smell | What it does | Where it belongs | Don't copy |
|---|---|---|---|
| Fat report controller | Builds a DTO from the request, calls a service, runs a transformer, returns JSON or an Excel download | Presentation (thin) calling Application `RunReport` / `ExportReport` | Transformer and `Excel::download` inside the controller |
| Free-form filter request | The client sends `columns[]` and `filters[].{field,operator,value}` by raw name | Presentation request + Application `RunReportInput` naming a **report**, not columns | Free-form `field`/`operator` from the client |
| Pass-through service with cache | Thin service plus `Cache::` calls | Application use case; cache as an Infrastructure decorator | `Cache::` in the service |
| Repository that filters by business rules | Picks the table, applies filters, hard-coded ids, calls the builder | Infrastructure store (table choice, SQL) and Domain `ReportDefinition` (business filters) | Business filters and magic ids in a repository |
| Column map mixing formulas and SQL | Logical column name to ClickHouse expression in one array | Split: formulas to Domain `MetricRegistry`; column mapping to Infrastructure | One map mixing business and SQL |
| Query-builder subclass fed by request strings | `Expression` built from request input | Infrastructure internals of the store | Raw `Expression` from request strings |
| Totals logic in a transformer | Pivots rows by period, computes totals, averages, percentages | Domain `ReportResult` (weighted totals are rules) | Totals logic in a transformer |
| Export taking un-scoped data | Maatwebsite export fed straight from a query | Infrastructure/Export behind `ReportExporter` | Export that bypasses access scoping |
| Models returned to controllers | Eloquent models for reference data used everywhere | Infrastructure/Persistence; map to entities | Returning models to controllers; duplicate per-side classes |
| Reflection/array DTO base class | Enums and DTO base in a global namespace | Enums with rules to Domain; `readonly` DTO classes | Reflection/array DTO base class |
| Connection called from a builder constructor | `DB::connection('clickhouse')` in a constructor | Infrastructure/ClickHouse | Facade calls in constructors |
| Default provider binds by class name only | No ports | A composition-root provider binding ports | Binding concrete classes without ports |
| No actor, no access policy | `hasPermission()` returns true | Domain `Actor`, `AccessPolicy`, port `ActorResolver` | Any "everything is allowed" default |

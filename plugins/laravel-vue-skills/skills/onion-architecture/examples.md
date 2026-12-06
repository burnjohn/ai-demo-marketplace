# Examples

Worked patterns for [SKILL.md](SKILL.md). Namespace root `Reporting\`. The "BAD" snippets mirror the shape of
old-style Laravel report code: they are shown so you recognise the smell, not to be reproduced.

---

## 1. Controller: from query-building to one use case

### BAD (old shape)

```php
public function getSalesReport(QueryFiltersRequest $request): JsonResponse
{
    $dto = QueryFiltersDTO::createFromRequest($request);          // raw columns[] and filters[].field
    $data = $this->statisticService->getOrderStatistics($dto);    // pass-through + cache
    $data = GroupedByDateTransformer::transform($data, $dto);     // totals logic in a transformer
    return response()->json($data);
}
```

No actor, no access check, the client names SQL-ish fields, totals logic sits outside any domain type.

### GOOD

```php
// Presentation/Http/Reports/RunReportController.php
final class RunReportController
{
    public function __construct(private readonly RunReport $runReport) {}

    public function __invoke(RunReportRequest $request, string $report): JsonResponse
    {
        $output = ($this->runReport)(RunReportInput::from(
            report: $report,                       // named report, not columns
            dimensions: $request->validated('dimensions', []),
            metrics: $request->validated('metrics'),
            period: $request->validated('period'),
            filters: $request->validated('filters', []),
        ));

        return ReportResource::make($output)->response();
    }
}
```

The actor is not an argument: the use case asks `ActorResolver` for it (section 3).

---

## 2. Port in Domain, adapter in Infrastructure, binding in the provider

```php
// Domain/Reporting/StatisticsStore.php
namespace Reporting\Domain\Reporting;

interface StatisticsStore
{
    public function run(ReportQuery $query): ReportResult;
}
```

```php
// Infrastructure/ClickHouse/ClickHouseStatisticsStore.php
namespace Reporting\Infrastructure\ClickHouse;

final class ClickHouseStatisticsStore implements StatisticsStore
{
    public function __construct(
        private readonly Client $client,                  // ClickHouseDB\Client: allowed here
        private readonly MetricSqlCompiler $compiler,     // metric expression -> SQL
    ) {}

    public function run(ReportQuery $query): ReportResult
    {
        $compiled = $this->compiler->compile($query);     // columns come from the registry, values are bound
        $rows = $this->client->select($compiled->sql, $compiled->bindings)->rows();

        return ReportResult::fromRows($query, $rows);     // totals are recomputed in the domain
    }
}
```

```php
// Infrastructure/Providers/ReportingServiceProvider.php (excerpt)
$this->app->bind(StatisticsStore::class, ClickHouseStatisticsStore::class);
```

Caching without touching the use case: a decorator.

```php
final class CachedStatisticsStore implements StatisticsStore
{
    public function __construct(
        private readonly StatisticsStore $inner,
        private readonly CacheRepository $cache,
        private readonly int $ttlSeconds,
    ) {}

    public function run(ReportQuery $query): ReportResult
    {
        // key includes the actor scope, otherwise merchant A can read merchant B's cached rows
        return $this->cache->remember($query->cacheKey(), $this->ttlSeconds, fn () => $this->inner->run($query));
    }
}

// provider
$this->app->bind(StatisticsStore::class, fn ($app) => new CachedStatisticsStore(
    $app->make(ClickHouseStatisticsStore::class),
    $app->make('cache.store'),
    (int) config('reporting.cache_ttl'),
));
```

---

## 3. Use case: actor, access policy, store, in that order

```php
// Application/Reporting/RunReport.php
namespace Reporting\Application\Reporting;

final class RunReport
{
    public function __construct(
        private readonly ActorResolver $actors,       // Domain port
        private readonly ReportCatalog $reports,      // Domain: named ReportDefinitions
        private readonly AccessPolicy $policy,        // Domain
        private readonly StatisticsStore $store,      // Domain port
    ) {}

    public function __invoke(RunReportInput $in): RunReportOutput
    {
        $actor = $this->actors->current();
        $definition = $this->reports->get($in->report);                    // unknown report -> domain exception -> 404/422

        $query = $this->policy->authorize(                                  // scope + metric filtering happen HERE
            $actor,
            $definition->request($in->dimensions, $in->metrics, $in->period, $in->filters),
        );

        return RunReportOutput::from($this->store->run($query), $actor);    // allowed columns for the client too
    }
}
```

Domain side, pure PHP:

```php
// Domain/Access/AccessPolicy.php
final class AccessPolicy
{
    public function authorize(Actor $actor, ReportRequest $request): ReportQuery
    {
        foreach ($request->metrics() as $metric) {
            if (! $metric->visibleTo($actor->role())) {
                throw MetricNotAllowed::for($metric, $actor->role());   // reject; or drop, per spec
            }
        }

        return ReportQuery::from($request)->scopedTo($actor->accountScope());
        // external roles: account id comes from the Actor. Any account filter in $request is ignored or rejected.
    }
}
```

```php
// Domain/Reporting/Metric.php (excerpt)
final class Metric
{
    public function __construct(
        public readonly MetricId $id,                 // 'margin'
        public readonly Expression $expression,       // domain expression over base measures: (grossAmount - payoutAmount) / grossAmount
        public readonly Aggregation $aggregation,     // weighted ratio, not mean of ratios
        public readonly Visibility $visibility,       // Public | OwnAccount | InternalOnly
    ) {}

    public function visibleTo(Role $role): bool
    {
        return match ($this->visibility) {
            Visibility::Public => true,
            Visibility::OwnAccount => true,                    // every role; the account scope limits it to own rows
            Visibility::InternalOnly => $role === Role::Internal,
        };
    }
}
```

(The point is that the decision is a domain function of
`Visibility` and `Role`, not an `if` in a controller or a hidden column in the UI.)

---

## 4. ActorResolver: one port, two adapters

```php
// Domain/Access/ActorResolver.php
interface ActorResolver { public function current(): Actor; }

// Infrastructure/Auth/HeaderActorResolver.php (local/dev environments only)
final class HeaderActorResolver implements ActorResolver
{
    public function __construct(private readonly Request $request, private readonly AccountRepository $accounts) {}

    public function current(): Actor
    {
        $role = Role::tryFrom((string) $this->request->header('X-Dev-Role'))
            ?? throw new UnauthenticatedActor();                  // no default to Internal
        if ($role === Role::Internal) {
            return Actor::internal();
        }
        $account = $this->accounts->findById(AccountId::from((int) $this->request->header('X-Dev-Account')))
            ?? throw new UnauthenticatedActor();
        return Actor::forAccount($role, $account->id());
    }
}

// Infrastructure/Auth/SessionActorResolver.php: reads the signed-in user, same Actor out.
```

The provider chooses by config (`reporting.header_actor` is `false` unless `APP_ENV=local`); the header resolver must
fail closed everywhere else.

---

## 5. Eloquent behind a repository

### BAD

```php
// Application use case
$account = \App\Models\Account::query()->where('name', $name)->first();   // Eloquent in Application, lookup by name
```

### GOOD

```php
// Domain/Account/AccountRepository.php
interface AccountRepository
{
    public function findById(AccountId $id): ?Account;
    public function save(Account $account): void;
}

// Infrastructure/Persistence/EloquentAccountRepository.php
final class EloquentAccountRepository implements AccountRepository
{
    public function findById(AccountId $id): ?Account
    {
        $row = AccountModel::query()->with(['billingProfile'])->find($id->value());

        return $row ? AccountMapper::toDomain($row) : null;   // Model never leaves this class
    }
}
```

---

## 6. Test seams

Domain: no framework.

```php
public function test_merchant_cannot_request_margin(): void
{
    $this->expectException(MetricNotAllowed::class);

    (new AccessPolicy())->authorize(Actor::forAccount(Role::Merchant, new AccountId(7)), $this->requestWith('margin'));
}
```

Use case: hand-built with fakes, no container.

```php
$useCase = new RunReport(
    new FixedActorResolver(Actor::internal()),
    ReportCatalog::default(),
    new AccessPolicy(),
    new InMemoryStatisticsStore($rows),
);
```

Feature (HTTP) tests per role prove that `internal-only` keys are absent from the JSON; those use the real
container and a test ClickHouse (see phpunit-testing).

---

## 7. Deptrac: seeing a violation and fixing it

Violating code:

```php
namespace Reporting\Domain\Reporting;

use Illuminate\Support\Collection;   // Domain -> Framework
```

`vendor/bin/deptrac analyse` reports:

```
Domain must not depend on Framework (Illuminate\Support\Collection)
```

Fix: use a plain `array` or a typed value object. Do not add `Framework` to `Domain`'s ruleset and do not
regenerate the baseline.

Baseline lifecycle:

```bash
# one-off, when adopting Deptrac on code that already has violations
vendor/bin/deptrac analyse --formatter=baseline
git add deptrac.baseline.yaml

# later, after fixing 3 violations
vendor/bin/deptrac analyse --formatter=baseline     # file shrinks
git diff --stat deptrac.baseline.yaml               # only deletions
```

The baseline file is a generated `skip_violations` map:

```yaml
deptrac:
  skip_violations:
    Reporting\Infrastructure\ClickHouse\OldBuilder:
      - Reporting\Domain\Reporting\ReportQuery
```

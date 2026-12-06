# Laravel best practices — examples

Companion to [SKILL.md](SKILL.md). Examples for **new** code in the target layout
(`src/{Domain,Application,Infrastructure,Presentation}`), plus the old shape they replace.

## 1. Metric registry instead of pass-through columns

Old shape (don't copy): the client sends `columns: ["grossAmount", "<anything>"]`, and a column-mapping helper maps
known words and leaves the rest in the SQL.

Target:

```php
<?php

declare(strict_types=1);

namespace App\Domain\Reporting;

enum MetricKey: string
{
    case GrossAmount = 'grossAmount';
    case PayoutAmount = 'payoutAmount';
    case Orders = 'orders';
    case Margin = 'margin';
}

enum Visibility: string
{
    case Public = 'public';
    case OwnAccount = 'own-account';
    case InternalOnly = 'internal-only';
}

final readonly class Metric
{
    public function __construct(
        public MetricKey $key,
        public Visibility $visibility,
        public string $unit,
    ) {}
}
```

The SQL expression for each metric lives in **Infrastructure** (`ClickHouseStatisticsStore`), keyed by `MetricKey`.
The domain never contains SQL.

```php
// Presentation: request validation rejects unknown keys with 422
public function rules(): array
{
    return [
        'metrics' => ['required', 'array', 'min:1', 'max:20'],
        'metrics.*' => ['string', Rule::enum(MetricKey::class)],
        'from' => ['required', 'date_format:Y-m-d'],
        'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        'granularity' => ['required', Rule::enum(Granularity::class)],
    ];
}
```

```php
// Application: the policy runs BEFORE the query exists
$allowed = $this->policy->permittedMetrics($actor, $query->metrics); // throws AccessDenied for internal-only
$sql = $this->store->run($query->withMetrics($allowed), $actor->scope());
```

## 2. FormRequest to DTO, in one place

```php
final class RunReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->actor()->mayRun(ReportName::from($this->route('report')));
    }

    /** @return array<string, mixed> */
    public function rules(): array { /* as above */ }

    public function toQuery(): ReportQuery
    {
        $v = $this->safe();

        return new ReportQuery(
            report: ReportName::from($this->route('report')),
            period: new Period(CarbonImmutable::parse($v['from']), CarbonImmutable::parse($v['to'])),
            metrics: array_map(MetricKey::from(...), $v['metrics']),
            granularity: Granularity::from($v['granularity']),
        );
    }
}
```

Note what is missing: no `account_id` field. For external roles the account comes from the `Actor`, so a client
cannot ask for somebody else's data.

## 3. Binding a port

```php
final class ReportingServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(StatisticsStore::class, ClickHouseStatisticsStore::class);
        $this->app->bind(ActorResolver::class, fn () => config('reporting.header_actor')
            ? $this->app->make(HeaderActorResolver::class)
            : $this->app->make(SessionActorResolver::class));
    }
}
```

`config('reporting.header_actor')` is defined in `config/reporting.php` as `env('REPORTING_HEADER_ACTOR', false)`,
so `env()` stays in config.

## 4. Streaming a large export instead of loading it

```php
return response()->streamDownload(function () use ($query, $actor): void {
    $out = fopen('php://output', 'w');
    foreach ($this->store->stream($query, $actor->scope()) as $row) {   // Generator, one row at a time
        fputcsv($out, $row);
    }
    fclose($out);
}, 'report.csv', ['Content-Type' => 'text/csv']);
```

The export uses the same use case and the same access rules as the screen, so it cannot return more
columns than the report does.

## 5. Eloquent behind a port

```php
// Domain
interface AccountRepository
{
    public function byId(AccountId $id): ?Account;
}

// Infrastructure/Persistence
final class EloquentAccountRepository implements AccountRepository
{
    public function byId(AccountId $id): ?Account
    {
        $row = AccountModel::query()->select(['id', 'name'])->find($id->value);

        return $row === null ? null : new Account(new AccountId($row->id), $row->name);
    }
}
```

## 6. Pint config when you adopt strict types

```json
{
    "preset": "laravel",
    "rules": {
        "declare_strict_types": true
    }
}
```

Run the project's lint command and commit the mechanical result in its own change, separately from behaviour changes.

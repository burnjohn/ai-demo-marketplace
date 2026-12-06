# PHPUnit testing — examples

Companion to [SKILL.md](SKILL.md).

## 1. Feature test on real MySQL + ClickHouse

```php
<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Partner;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Tests\Concerns\InteractsWithClickHouse;
use Tests\TestCase;

final class ReportTotalsTest extends TestCase
{
    use DatabaseTruncation;
    use InteractsWithClickHouse;

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpClickHouse();
        $this->account = Account::factory()->create();
    }

    public function test_REP_03_total_margin_is_weighted(): void
    {
        // MySQL rows first
        $partner = Partner::factory()->forAccount(Account::factory()->create())->create();

        // then statistics (reloads dictionaries inside)
        $this->insertStatistics([
            ['event_date' => '2026-01-15', 'accountId' => $this->account->id, 'partnerId' => $partner->id, 'grossAmount' => 100, 'payoutAmount' => 70],
            ['event_date' => '2026-02-10', 'accountId' => $this->account->id, 'partnerId' => $partner->id, 'grossAmount' => 900, 'payoutAmount' => 450],
        ]);

        $rows = $this->postJson(route('reports.run', 'sales'), $this->payload())
            ->assertOk()
            ->json('data');

        $total = collect($rows)->firstWhere('partnerName', 'Total');

        // weighted: (30 + 450) / (100 + 900) = 48.0 %, NOT the mean of 30 % and 50 % = 40 %
        $this->assertEqualsWithDelta(48.0, $total['marginTotal'], 0.005);
    }
}
```

(`marginTotal` and `payload()` are illustrative; write a payload helper for your own endpoint and check the real key
names against the response.)

## 2. Unit test with data provider and no Laravel

```php
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class MoneyTest extends TestCase
{
    #[DataProvider('additions')]
    public function test_REP_02_sum_keeps_cents(int $a, int $b, int $expected): void
    {
        $this->assertSame($expected, (new Money($a))->plus(new Money($b))->cents);
    }

    /** @return array<string, array{int, int, int}> */
    public static function additions(): array
    {
        return [
            'zero' => [0, 0, 0],
            'cents carry' => [99, 1, 100],
        ];
    }
}
```

## 3. Role sweep: internal-only metrics never leak

```php
final class InternalOnlyMetricsTest extends TestCase
{
    use DatabaseTruncation;
    use InteractsWithClickHouse;

    /** @return iterable<string, array{string, Role}> */
    public static function reportsAndRoles(): iterable
    {
        foreach (ReportName::cases() as $report) {
            foreach ([Role::Merchant, Role::Partner] as $role) {
                yield "{$report->value} as {$role->value}" => [$report->value, $role];
            }
        }
    }

    #[DataProvider('reportsAndRoles')]
    public function test_AUTH_03_response_never_contains_internal_only_metrics(string $report, Role $role): void
    {
        $this->seedTwoAccountsWithTraffic();
        $forbidden = MetricRegistry::default()->keysWithVisibility(Visibility::InternalOnly); // derived, not hard-coded

        $json = $this->actingAsRole($role)->postJson(route('reports.run', $report), [])->assertOk()->json();

        $keys = $this->allKeysRecursive($json);   // every depth: rows, totals, average, charts, "Other" slice
        foreach ($forbidden as $metric) {
            $this->assertNotContains($metric, $keys, "report=$report role={$role->value} leaked $metric");
        }
    }

    /** @param array<mixed> $data  @return list<string> */
    private function allKeysRecursive(array $data): array
    {
        $keys = [];
        $walk = function (array $node) use (&$walk, &$keys): void {
            foreach ($node as $k => $v) {
                if (is_string($k)) {
                    $keys[] = preg_replace('/^\d{4}-\d{2}__/', '', $k); // pivot keys look like "2026-01__margin"
                }
                if (is_array($v)) {
                    $walk($v);
                }
            }
        };
        $walk($data);

        return $keys;
    }
}
```

If pivoted columns are named `YYYY-MM__metric`, strip the period prefix before comparing; also check suffixes such as `_percent`, `Total`, `Average`.
`actingAsRole`, `seedTwoAccountsWithTraffic`, `Role`, `MetricRegistry` and the `reports.run` route are
illustrative; adapt them to your project.

## 4. Minimal snapshot helper (no new dependency)

```php
trait AssertsSnapshot
{
    /** @param array<mixed> $actual */
    protected function assertMatchesSnapshot(string $name, array $actual): void
    {
        $path = base_path("tests/Snapshots/{$name}.json");
        $json = json_encode($this->normalise($actual), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";

        if (getenv('UPDATE_SNAPSHOTS') === '1') {
            file_put_contents($path, $json);
        }

        $this->assertFileExists($path, "Missing snapshot {$name}; run with UPDATE_SNAPSHOTS=1 and review the diff");
        $this->assertSame(file_get_contents($path), $json, "Snapshot {$name} differs: numbers changed");
    }

    /** @param array<mixed> $data @return array<mixed> */
    private function normalise(array $data): array
    {
        ksort($data);
        foreach ($data as $k => $v) {
            if (is_array($v)) { $data[$k] = $this->normalise($v); }
            elseif (is_float($v)) { $data[$k] = round($v, 2); }
        }

        return $data;
    }
}
```

`ksort` on a list reorders nothing for sequential keys; row order in a report is part of the contract.
Note `UPDATE_SNAPSHOTS=1` has to reach the container: `docker compose exec -e UPDATE_SNAPSHOTS=1 app php artisan test --filter=...`.

## 5. Query-injection regression test

```php
public function test_REP_01_unknown_or_malicious_field_is_rejected(): void
{
    foreach (['nope', "margin); DROP TABLE x --", "a' OR '1'='1", 'a\\'] as $field) {
        $this->postJson(route('reports.run', 'sales'), $this->payload([
            'filters' => [['field' => $field, 'operator' => '=', 'value' => '1']],
        ]))->assertStatus(422);
    }
    // the statistics table is still there and answers
    $this->postJson(route('reports.run', 'sales'), $this->payload())->assertOk();
}
```

This test would **fail** on old-style code that lets unknown filter fields through to a raw `Expression`; that is the
point. Add it with the change that introduces the
whitelist, not before.

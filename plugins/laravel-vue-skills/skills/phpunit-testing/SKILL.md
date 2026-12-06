---
name: phpunit-testing
description: "PHPUnit 11 testing for a Laravel app - unit tests for the domain without Laravel, feature tests for use cases and HTTP, contract tests against an OpenAPI file, a ClickHouse test trait and why DatabaseTruncation (not transactions), factories, golden snapshots for report numbers, requirement-ID test names, role/access tests, and avoiding false-green runs."
when_to_use: "Writing, running, reviewing or fixing any test under tests/ - a new report metric, access rule, role check, export, repository or ClickHouse query; adding a golden snapshot; deciding unit vs feature; a test is flaky or 'passes' with 0 tests; the user asks how to run tests or how to name them after requirement IDs. NOT for production code style, validation or Eloquent usage - that is laravel-best-practices; NOT for Vue/frontend tests."
version: 1.0.0
---

# PHPUnit 11 testing

Assumed setup: PHPUnit 11.5, `phpunit.xml` with suites `Unit` (`tests/Unit`) and `Feature` (`tests/Feature`), MySQL 8 +
ClickHouse 24.8 both **real** (no mocks of the databases), usually run in Docker through a Makefile target. The
project's AGENTS.md gives the exact test command; this skill writes it as `make test`.

Examples: [examples.md](examples.md). Sources: [references.md](references.md).
Code-writing rules live in [laravel-best-practices](../laravel-best-practices/SKILL.md).

## Severity Levels

- **CRITICAL** — the test can pass while the product is wrong (false green, leaked data)
- **HIGH** — flaky or misleading test
- **MEDIUM** — consistency, traceability

---

## 1. Running tests, and not fooling yourself (CRITICAL)

```bash
make test                                   # docker compose exec app php artisan test --compact
docker compose exec app php artisan test --filter=REQ_03
docker compose exec app vendor/bin/phpunit --testsuite=Unit
```

`make test` uses separate test databases (MySQL and ClickHouse, configured in `phpunit.xml`), so development data is
safe. The containers must be up. Run the **Unit** suite alone for fast feedback; run everything before
you say "done".

A run is only green if **all** of these hold:

1. **Exit code is 0.** Check `echo $?` / the tool's exit status, not just the last line. `make` passes the exit
   code of `docker compose exec` through.
2. **The test count is what you expect.** Read `Tests: N, Assertions: M`. A new test must raise N by at least one.
   `--filter` that matches nothing runs zero tests; that is not a pass, so read the count.
   `failOnEmptyTestSuite` is `false` by default (documented), so an empty selection can exit 0 unless configured.
3. **No skipped/risky/warning you did not expect.** Defaults: `failOnWarning`, `failOnRisky`,
   `failOnEmptyTestSuite` are all `false`, so a warning or risky test still exits 0. A test with no assertions is
   reported as risky (`beStrictAboutTestsThatDoNotTestAnything` defaults to `true`) but does not fail the run.
   Read the summary for `Warnings:`, `Risky:`, `Skipped:`.
4. **The test can fail.** For a new test or a bug fix, watch it fail first (revert the fix or change the expected
   value), then pass. A test you never saw red proves nothing.
5. **Infrastructure errors are not passes.** If ClickHouse/MySQL is down, setUp errors; do not rerun until it
   "goes away" and do not catch the exception in the test.
6. **Stale cache.** `.phpunit.result.cache` may exist in the repo root; it only affects ordering options, never
   delete tests or `--filter` to get green.

Recommended hardening (propose it as its own change if it is not set): in `phpunit.xml` add
`failOnWarning="true" failOnRisky="true" failOnEmptyTestSuite="true"` to the `<phpunit>` element. Then a warning
or an empty suite breaks CI instead of passing silently. CI should run PHPUnit with MySQL and ClickHouse
service containers; keep local and CI the same.

Never edit an assertion to match wrong output. If a number changed, decide whether it is a bug or an approved
change (section 8).

## 2. Layout: what goes where (HIGH)

```
tests/
  Unit/         domain only, no Laravel, no database
  Feature/      use cases and HTTP against real MySQL + ClickHouse
  Contract/     API responses validated against the OpenAPI file
  Snapshots/    golden JSON for report numbers (section 8)
  Concerns/     traits (InteractsWithClickHouse)
  Support/      builders, actors, assertion helpers
```

| Kind | Extends | Touches | Example |
|---|---|---|---|
| Unit | `PHPUnit\Framework\TestCase` | Nothing external | `MetricRegistry`, `AccessPolicy`, `Money`, `Period` |
| Feature | `Tests\TestCase` | Laravel app, MySQL, ClickHouse | `RunReport` use case, `POST /api/v1/reports/{name}` |
| Contract | `Tests\TestCase` | HTTP + `openapi.yaml` | every documented response matches its schema |

- Domain tests must not boot Laravel: extend `PHPUnit\Framework\TestCase` (not `Tests\TestCase`) and use a
  `#[DataProvider]` with named data sets.
- Don't test the framework or a getter. Test rules: weighted totals, access, formulas, rejection of unknown fields.
- When you add the first contract test, add a `Contract` testsuite entry to `phpunit.xml`, otherwise the tests never
  run (see 1.2).

## 3. Test class conventions (MEDIUM)

- `declare(strict_types=1);` first (new tests should have it).
- `final class ...Test`; one behaviour per test; Arrange / Act / Assert with blank lines.
- Method names are `test_<REQ_ID>_<behaviour_in_snake_case>` (section 7). The `test_`
  prefix is the common style; the `#[Test]` attribute is also valid PHPUnit 11 but pick one style per file.
- Data providers are `public static` and annotated with `#[DataProvider('name')]` (PHPUnit 11 uses attributes).
  Give data sets string keys: they become the failure message.
- Prefer `assertSame` for strings/ints and ids. Old tests often use `assertEquals` for numbers, which is loose (`'100' == 100`, `66.67 == '66.67'`).
  For money and percentages use `assertEqualsWithDelta($expected, $actual, 0.005)` or compare strings of fixed
  decimals; never rely on loose equality to hide a type change.
- No sleeps, no real clock: freeze time with `$this->travelTo(...)` / `Carbon::setTestNow()` in feature tests.
- Do not share state across tests through static properties, except the install flag in the ClickHouse trait.

## 4. The ClickHouse trait and DatabaseTruncation (CRITICAL)

A test trait such as `tests/Concerns/InteractsWithClickHouse.php` (the project's AGENTS.md says where it lives). Usage:

```php
final class MyReportTest extends TestCase
{
    use DatabaseTruncation;          // Illuminate\Foundation\Testing\DatabaseTruncation
    use InteractsWithClickHouse;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpClickHouse();    // after parent::setUp(), the app container must exist
    }
}
```

What it does:

- First test in the process: a schema service drops and recreates the dedicated test ClickHouse database. A static
  flag makes this run **once per PHP process**, not once per test.
- Every test: `truncateStatistics()` empties the statistic tables.
- `insertStatistics($rows)` first runs `SYSTEM RELOAD DICTIONARIES`, then inserts rows built by a row factory such as
  `makeStatisticRow()` (sensible defaults: a fixed date, a fixed order count, amounts `0`).

**Why `DatabaseTruncation` and not `RefreshDatabase` (transactions).** `RefreshDatabase` runs each test inside
a MySQL transaction that is rolled back. Rows created in that transaction are **uncommitted**. ClickHouse
dictionaries read MySQL through *their own connection* (the ClickHouse connection config, dictionary host `mysql`), so they
cannot see uncommitted rows; names, status and discount rates would come back empty and the report
would be wrong in a way that looks like a code bug. `DatabaseTruncation` commits the data and empties the tables
afterwards. It is slower than `RefreshDatabase` (Laravel docs say so) and that is the accepted price.
ClickHouse itself has no per-test rollback either, hence the explicit truncation.

Rules:

1. **Never add `RefreshDatabase` or `DatabaseTransactions` to a test that reads ClickHouse dictionaries.**
2. **Create MySQL rows first, then call `insertStatistics()`.** The reload inside it is what makes the new
   accounts visible. Reversed order gives empty dictionary attributes.
3. Do not call `insertStatistics()` twice expecting the first batch to survive a dictionary change without
   re-reading what you assert on; insert all rows of a scenario in one call.
4. Use ids from the factories (`$partner->id`), never hard-coded ids (old code sometimes has magic id lists such as
   `partnerId in [7504, 8562, 8563]`; do not bake them into tests).
5. Tests must not depend on the development database or its seed. They build their own rows. Only golden-snapshot tests
   may load a fixed seed, and they load it explicitly (section 8).
6. `phpunit.xml` sets `CLICKHOUSE_DICTIONARY_LIFETIME_MIN/MAX=0`; do not rely on time-based refresh.
7. Tests must be order-independent: run a single test (`--filter`) and the whole suite, both must pass.

## 5. Factories (MEDIUM)

Factories live under `database/factories` (or the project's seed folder): `AccountFactory`, `PartnerFactory`,
`UserFactory`. Compose with named states instead of long attribute arrays:

```php
$account = Account::factory()->create(['name' => 'Apex Retail']);
$partner = Partner::factory()->forAccount($account)->commissionRate(10)->create();
```

- Add a state (`->suspended()`, `->commissionRate(10)`) when a scenario needs it, rather than inline arrays.
- Set only attributes the test asserts on; leave the rest to the factory so the test says what matters.
- A factory must produce a valid row with no arguments (and unique values via `fake()->unique()`).
- Statistics rows are arrays through `makeStatisticRow()`, there is no factory for them; if you add many tests
  that need a builder, create a `tests/Support/StatisticRow` builder rather than copy-pasting arrays.

## 6. HTTP/feature tests (HIGH)

- Call the real route by **name**: `$this->postJson(route('reports.run'), $payload)`
  (named routes survive URL changes).
- Assert status first (`assertOk()`, `assertStatus(422)`), then structure (`assertJsonPath`,
  `assertJsonStructure`), then numbers.
- Always test the **negative** path of validation: unknown field/metric → 422, missing required
  param, forbidden operator.
- Query-injection test (cheap, valuable): send a metric/field such as `margin); DROP TABLE x --`, a quote
  `'` and a backslash in a filter value, and assert 422 or a harmless result and that the stat table still exists.
  See laravel-best-practices section 1 for why.
- Use `assertJson` on fixtures built by the test, never on values copied from a screen.

## 7. Name tests by requirement IDs (MEDIUM)

If the project keeps a spec with stable requirement IDs, every ID should be covered by at least one test that
**names it**. Use the project's own ID scheme; the examples use `REP-03`-style IDs (report rules), `AUTH-03` (access)
and `EXP-01` (export).

```php
public function test_REP_03_total_margin_is_weighted(): void
public function test_AUTH_03_merchant_response_never_contains_internal_only_metrics(): void
public function test_EXP_01_export_has_same_columns_as_report(): void
public function test_REP_01_unknown_metric_is_rejected_with_422(): void
```

- Prefix the **method name** with the ID (underscores, `test_` first so PHPUnit discovers it). Greppable:
  `grep -rn "REP_03" tests/` must find the test.
- Optionally add `#[Group('REP-03')]` so `--group=REP-03` runs them. Group names use the spec's hyphenated form.
- A requirement with several rules gets several tests with the same prefix.
- When a spec adds an ID, the plan lists the tests that will name it; a task is not done until they exist and
  were seen failing without the change.
- Do not name a test after an ID it does not verify just to tick the box.

## 8. Golden snapshots for report numbers (HIGH)

Golden snapshots of API responses on a fixed seed: a change in numbers fails CI unless an approved spec includes the
snapshot update.

If `composer.json` has no snapshot library, do not add one without a decision; a 20-line helper is enough:

```php
tests/Snapshots/sales-report.internal.2026-01.json       // the golden file, reviewed in PRs
tests/Support/AssertsSnapshot.php                            // assertMatchesSnapshot(string $name, array $actual)
```

Rules:

- The snapshot is generated from a **fixed, committed seed** (the same data the reports run on), loaded by the
  test, never from a live development database.
- Compare normalised JSON (sorted keys, numbers rounded to the documented precision). Drop volatile fields
  (timestamps, ids that depend on insert order) before comparing.
- Updating requires an explicit action: `UPDATE_SNAPSHOTS=1 make test` writes the file; the default run never
  writes. A missing snapshot **fails**, it does not create itself (that would be a false green).
- A diff in a snapshot file in a PR is a numbers change: it must reference the approved spec in the PR
  description. Reviewers read the JSON diff, not just the test result.
- One snapshot per report × role × representative parameter set (period pivot, comparison, loss-making
  filter). Keep them small enough to review.
- Snapshots do not replace the targeted unit assertions of section 3 (formulas, weighted totals): they catch
  *unintended* movement, the targeted tests explain *intended* numbers.

## 9. Role and access tests (CRITICAL)

The product rules (what internal-only means, scope always from the Actor, any debug resolver off outside local) belong
to the project's security guidelines. This section is only **how to test them**, mechanically for every report, not
as a spot check:

```php
foreach (Role::cases() as $role) { ... }       // or a data provider over [report × role]
```

- Derive the forbidden list from the metric registry's `internal-only` visibility class in the test, so a **new**
  internal-only metric is covered automatically; do not hard-code a list that goes stale.
- For each report and for each external role (merchant, partner):
  1. Request every metric explicitly → forbidden metrics are rejected (403/422 per spec) **or** absent.
  2. Request with no metric list (default columns) → forbidden metrics are absent.
  3. Walk the whole JSON recursively and assert no forbidden key appears at any depth (`totals`, `average`, chart
     series, "Other" slice, error messages).
  4. Repeat for the export (CSV/XLSX header row).
- Scope: as merchant of account A, send `account_id=B` in the body or a filter; insert rows for both A and B
  and assert B's numbers are absent (A's data or 422, never B's).
- An account that is on both sides of a trade sees both of its own sides, still no internal-only metrics.
- Resolver parity: run the same access suite against `HeaderActorResolver` and `SessionActorResolver`; results must be
  identical.
- Debug resolver off: with `reporting.header_actor=false` the actor header is ignored.
- Set the actor through the real resolver/middleware path, never `withoutMiddleware`, or the test proves nothing.

## 10. Do and don't

- Do assert on behaviour through the public entry point (HTTP, use case), not private methods.
- Do keep each test independent; Do give failure messages when a loop hides which case failed
  (`$this->assertArrayNotHasKey($k, $row, "role=$role report=$name")`).
- Don't mock MySQL/ClickHouse or the repository in a feature test. Mock only at a **port** in unit tests
  (a fake `StatisticsStore` implementing the interface is better than Mockery for domain tests).
- Don't use `markTestSkipped` to get green; a skip needs a linked reason and an owner.
- Don't leave `dump()`/`dd()`/`var_dump` in tests.
- Don't commit a snapshot you did not read.

## 11. Test review checklist (MEDIUM)

Use when reviewing a diff or an existing suite. A test can pass and still be worth nothing. Report findings;
do not delete or rewrite tests without approval, and report suite-wide patterns once.

- [ ] **Each test detects a distinct defect.** Ask "which bug would this catch that no other test catches?". Where the
      same matrix exists at two layers, keep the full matrix in the lower layer (rule class, policy, domain unit) and
      one case at the endpoint to prove the wiring. Never remove the last endpoint case.
- [ ] Tests assert observable behaviour or a contract, and survive a refactor that keeps behaviour. No tests of
      framework internals or getters.
- [ ] The name states the result, the condition and, for an API error, the status code (plus the requirement ID, section 7).
- [ ] Expected values are known constants worked out by hand, not computed with the implementation's own logic.
- [ ] A write test asserts the response, the stored state and side effects. Each fake has an assertion.
- [ ] Time, randomness, sleeps and outbound HTTP are controlled; the test passes alone and in any order.
- [ ] **Cross-account access returns 404.** Another account's record id (detail, drill-down, export id) gets `404`, so
      the response does not confirm the record exists. `403` is for a role that may not use a whole report or metric
      (a merchant asking for an internal-only report): the report is public knowledge. Use these consistently across
      endpoints and assert the exact status, not just "not 200". Unauthenticated is `401`.
- [ ] **Endpoint tests assert status + shape + forbidden fields**: status first, then `assertJsonStructure`/paths for the
      shape, then that no forbidden (internal-only) key appears (section 9). Add the missing-auth, wrong-role,
      wrong-account, validation-failure and valid-request cases; the valid case also asserts persisted state.
- [ ] The full permission matrix is asserted against `AccessPolicy` in a unit test; HTTP tests prove only that the
      endpoint calls it (one refused role is enough).
- [ ] Each validation rule has a test through the endpoint that asserts the user-visible message; reject-path tests send
      the invalid input, not "the rules array contains X".

Not adopted from the external source this list is based on: its advice to use `LazilyRefreshDatabase` (conflicts with
section 4) and to write the feature test first (domain rules are tested unit-first here).

## Quick checklist

- [ ] `make test` exit code 0, test count rose, no unexpected Warnings/Risky/Skipped
- [ ] New test seen failing before the change
- [ ] Name carries the requirement ID (if the project has them), greppable
- [ ] MySQL data created before `insertStatistics()`; `DatabaseTruncation`, not `RefreshDatabase`
- [ ] Review pass done with section 11 (distinct defects, 404 cross-account)
- [ ] Role test derives the forbidden metrics from the registry and walks the whole response and the export
- [ ] Snapshot changes come with an approved spec reference
- [ ] Lint and static analysis still green (tests may be outside the PHPStan paths, Pint still applies)

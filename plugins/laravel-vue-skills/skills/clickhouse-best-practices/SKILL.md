---
name: clickhouse-best-practices
description: Design and query ClickHouse 24.8 as a statistics store next to MySQL - table engines, ORDER BY, materialized views, dictionaries keyed by id, weighted-ratio queries, source-table choice, safe parameterized SQL. Follow it before touching ClickHouse DDL or query code.
when_to_use: Use when adding or changing a ClickHouse table, materialized view or dictionary, writing a ClickHouse query or a metric expression, choosing between a raw table and its monthly or yearly aggregates, debugging a view that stays empty or a dictGet that returns a default, or writing a ClickHouse feature test. NOT for MySQL reference tables or Laravel migrations - that is mysql-table-design. NOT for PHP layering or access rules - that is onion-architecture.
version: 1.0.0
---

# ClickHouse best practices (ClickHouse 24.8)

Stack facts assumed by this skill: ClickHouse 24.8 holds statistics; MySQL 8 holds reference data; ClickHouse reads
MySQL through dictionaries. DDL lives in versioned `.sql` files in the repository (the project's AGENTS.md says
where); connection placeholders such as `{{host}}` are filled by an install command rather than committed. Tests run
against a real ClickHouse in a separate test database.

The examples use a multi-tenant order-reporting app: a raw `order_events` table (orders, `grossAmount` paid by the
customer, `payoutAmount` paid to the partner) with hourly, monthly and yearly aggregates, plus an internal-only
`margin` metric (`grossAmount - payoutAmount`) that external roles must never see.

This skill aligns with ClickHouse's official agent skills (`ClickHouse/agent-skills`, rule set
`clickhouse-best-practices`, Apache 2.0; section 11 is adapted from it, see `THIRD_PARTY.md`). When you apply a rule, cite its name (for example
`schema-pk-cardinality-order`) or say "general ClickHouse guidance". See `references.md`. Rules tagged
`[project]` are conventions of this skill set that you should check against the project's own docs.

## 0. Legacy vs target conventions (read first)

| Topic | Legacy shape you may meet | Target |
|---|---|---|
| Account identity in dictionaries | Dictionaries keyed by account **name** (`COMPLEX_KEY_HASHED`, `PRIMARY KEY name`); statistics reach them via `dictGetString('account_dict','name', accountId)` then `tuple(name)` | Dictionaries keyed by **id**. Renaming an account changes a label only |
| Metrics | Per-model column-expression strings copied once per storage table | One `MetricRegistry` definition compiled per storage table |
| Account ids in formulas | Hard-coded `has([101, 202, 303], accountId)` lists inside expressions | Treat as an open business question; never copy them into new code, never "fix" them silently (numbers are the contract) |

Mark anything name-keyed as **legacy** in code comments and specs. New dictionaries are keyed by id.

## 1. Engine choice

| Need | Engine | Notes |
|---|---|---|
| Raw facts, append-only | `MergeTree` | `order_events` |
| Pre-summed numeric columns, same grain every time | `SummingMergeTree` | `order_events_hourly`, `order_events_margin_history`. Merges are eventual; rows with the same key can coexist, so queries **still** use `sum()` + `GROUP BY` |
| Several aggregate kinds, or states you must re-merge at coarser grain | `AggregatingMergeTree` with `AggregateFunction(sum, UInt32)` columns | `order_stats_monthly`, `order_stats_yearly`. Write with `sumState`, read with `sumMerge` |
| Corrections to existing rows | `ReplacingMergeTree` | Do not model corrections as UPDATE (section 8) |

Rules:

- Keep the raw table. Aggregated targets are derived and can be rebuilt from raw; a bad key in a Summing/Aggregating
  table must never be the only copy of the data (docs recommend raw in MergeTree).
- `SummingMergeTree` sums **all** numeric non-key columns on merge and keeps an arbitrary value for other
  non-key columns. Put every dimension in `ORDER BY`; do not rely on non-key columns.
- `AggregatingMergeTree` columns hold binary states. Selecting the column plain returns unreadable bytes;
  always `sumMerge(col)` (or `finalizeAggregation(col)` per row).
- `-State` / `-Merge` pairs must match the declared type: `sumState(x)` into `AggregateFunction(sum, T)`.
  A second-level MV reading a state column must use `sumMergeState(col)` (state-to-state) or `sumMerge(col)` into a
  plain `Summing` target. `sumState(stateColumn)` is a type error or a wrong result.
- `[project]` Money stored as `Float32` (`grossAmount`, `payoutAmount`) has ~7 significant digits, so large sums drift.
  Do not change types casually (published numbers are the contract), but never promise exact cents on such columns
  without a spec. Prefer `Decimal` or `Float64` for new money columns and say why.

## 2. ORDER BY, primary key, partitioning

- ORDER BY **is** the sparse primary index and cannot be changed after creation: decide it before `CREATE`
  (`schema-pk-plan-before-creation`).
- Put frequently filtered columns first, low cardinality before high (`schema-pk-prioritize-filters`,
  `schema-pk-cardinality-order`). Filters must hit a **prefix** of the key to prune granules
  (`schema-pk-filter-on-orderby`).
- For `Summing/AggregatingMergeTree` the ORDER BY is also the **merge key**: two rows collapse only if every
  ORDER BY column is equal. Adding a high-cardinality column (an order id, a timestamp) destroys compaction.
- `[project]` A raw table with `PARTITION BY event_date` (one partition per day) and an ORDER BY of ~35 columns is a
  smell. Daily partitions are acceptable for ~14 months (about 430 parts of data) but do not
  scale to years. For new tables prefer partitioning by month
  (`toYYYYMM`) or none (`schema-partition-start-without`, `schema-partition-lifecycle`: partition for lifecycle,
  not for query speed). Do not add partitions "to speed queries up".
- Types: smallest native type that fits (`UInt32` ids, `Date`/`DateTime`, not strings), `LowCardinality(String)` for
  small value sets, avoid `Nullable` and use defaults (`schema-types-*`). A dictionary attribute may be
  `Nullable(DateTime)` because MySQL has NULLs; keep that at the dictionary edge only.

## 3. Materialized views are insert triggers

An MV is a trigger on **inserts into its source table**. It transforms the inserted **block** and writes it to
the target. It does not see existing data, merged data, updates or deletes.

- Creating an MV does not backfill. Backfill with an explicit `INSERT INTO target SELECT ...` for the historic
  range, in a controlled window (or create the MV `TO` an existing table you already filled).
- Every MV `SELECT` must `GROUP BY` all non-aggregate selected columns, and the result columns must line up with
  the target table columns by name and type.
- Inserting into the raw table fans out to every MV on it, synchronously. A failing MV fails the insert.
- Values computed at insert time are **frozen**. `order_events_margin_history` calls `dictGet` for
  the account owner id inside the MV `SELECT`: reassigning an owner in MySQL does not change history already
  written. That is the point of a "history" table; do not use the same trick where the current value is wanted.
  Resolve current values at query time instead (section 5).
- Cascading: the official guide ("Cascading materialized views", see `references.md`) documents cascades as
  supported: an MV can select from the target table of another MV and fires when the first MV writes a block. If a
  cascade seems not to fire, the usual cause is a state-column mismatch (a second-level view applied `sumState` to
  `AggregateFunction` columns instead of `sumMergeState`). Before you rely on either claim, reproduce it on a scratch
  database (see `examples.md`, "Cascade probe") and record the result. Keep the caveat from the guide: a cascade sees
  the inserted block, not the merged state of the first target.
- Prefer the **same grain from raw** for new aggregates (as today) unless you have measured a cascade benefit.
  Direct-from-raw views double the insert-time work but are independent and easy to rebuild.
- Refreshable MVs (`REFRESH EVERY ...`) are for complex joins, not for hot aggregation (`query-mv-refreshable`).

## 4. Dictionaries (reference data from MySQL)

Syntax (24.8 DDL): `CREATE DICTIONARY name (...) PRIMARY KEY ... SOURCE(MYSQL(...)) LIFETIME(MIN a MAX b) LAYOUT(...)`.

- **LIFETIME is in seconds.** `MIN 30 MAX 60` means each reload happens at a random time 30-60 s after the last;
  `LIFETIME(0)` disables reloading. `[project]` values come from `config/database.php`
  (`CLICKHOUSE_DICTIONARY_LIFETIME_MIN/MAX`, defaults 30/60), so a change shows up "within a minute".
- A reload runs the whole source query unless you configure `invalidate_query` (a one-row fingerprint query; the
  dictionary reloads only when its result changes, for example `SELECT max(updated_at) FROM accounts`) or
  `update_field` (partial reload of rows with `update_field >= last update time`; use `update_lag` for clock
  slack). These need an always-changing column such as `updated_at`; Laravel `timestamps()` provides it.
  `update_field` does **not** see hard deletes: use full reloads or soft delete flags for dictionaries.
  The MySQL source page documents `invalidate_query`, `where`, `fail_on_connection_loss`, replicas; check the
  sources page for the exact `update_field` support in your version before using it.
- Layout: `FLAT` needs a `UInt64` key and allocates an array up to the largest key (`max_array_size` default
  500000; exceeding it fails the dictionary creation). Good for dense auto-increment ids.
  Use `HASHED` for sparse or large ids, `COMPLEX_KEY_HASHED` for composite or string keys.
- **Key by id, not by name.** Legacy shape: `account_dict` with `PRIMARY KEY name`. A rename breaks the link between
  fact rows (`account_name` stored on a settings row) and the account row, two spellings of one account become two
  rows, and two-hop `dictGet` is slower. Target shape: `account(id) -> name, ...`, `partner(id) -> account_id, ...`,
  then `dictGet('account','name', dictGet('partner','account_id', toUInt64(partnerId)))`.
- Key type mismatch to avoid repeating: one dictionary keyed by `UInt64` and a sibling keyed by `UInt32` forces
  different `dictGetUInt64` / `dictGetUInt32` calls. Use `UInt64` for dictionary ids everywhere.
- A reference dictionary keyed by a real id (for example `discount_rules`: id -> name, rate) is referenced from
  statistics by a stored id column (even a `String` one), converted with `toUInt64OrZero(ruleId)`.
  Unknown ids resolve to the attribute default (`rate 0`). Use `dictHas` when "missing" must differ from
  "zero" (for example `SUMIf(..., dictHas(...))`) and `dictGetOrDefault` for an explicit default.
- Dictionaries referenced by an expression but not defined in the DDL files make that query fail on a clean install.
  Do not add expressions that depend on undefined dictionaries; add the DDL first.
- A dictionary created from a DDL file is in the **current database**, so `dictGet('account', ...)` resolves to
  `<db>.account`. Tests use a separate test database for that reason.
- Dictionary attributes use `DEFAULT` for missing keys, so a missing account shows the default ('Unknown'), not an error. Tests must assert a **known** name, not just "no error".
- MySQL credentials in `SOURCE(...)`: give the dictionary a dedicated read-only MySQL user. Never put real
  credentials in committed DDL; use `{{...}}` placeholders.

## 5. Query patterns

- Resolve names **after** aggregation: group by the id, then `dictGet` on the grouped result, instead of
  grouping by `dictGetString(...)` expressions (grouping by `dictGetString(...)` expressions is correct but
  evaluates the dictionary per row).
- Aggregate tables: read `AggregateFunction` columns only through `-Merge` and always `GROUP BY` the dimensions
  you want; never assume one row per key.
- Avoid `FINAL` on Summing/Aggregating tables: `sum(...) GROUP BY` already gives the right answer without the
  single-threaded merge cost. Use `FINAL` only for `ReplacingMergeTree` read-your-latest semantics and keep the
  scan narrow. Never run `OPTIMIZE ... FINAL` to "fix" results (`insert-optimize-avoid-final`).
- **Ratios are computed from sums, never averaged.** Margin % = `sum(margin) / sum(grossAmount) * 100`
  (a weighted ratio). Average of per-row or per-period percentages is wrong. Guard the divisor:
  `if(sum(grossAmount) = 0, 0, ...)` (or `nullIf` and decide what the report shows). Totals rows recompute from base
  measures (`grossAmount`, `payoutAmount`, ...), never from rounded displayed values. Round once, at the end.
- Joins: prefer a dictionary (`dictGet`) over a JOIN for small reference data (`query-join-consider-alternatives`).
  If you must JOIN, filter before joining, use `ANY` when one match is enough, set `join_use_nulls = 0`
  (`query-join-*`).
- Select only the columns you need; filter on the ORDER BY prefix and the date column so granules are pruned.
- Inspect plans with `EXPLAIN indexes = 1 SELECT ...` before claiming a query is fast (agree a latency budget, for example reports over 14 months under 2 s p95).
- Agents exploring a database: discover the schema first (`DESCRIBE`, `system.tables`), then follow section 11.

## 6. Choosing the source table without changing results

A repository or store class picks the table. The invariant: **the same request returns the same
numbers from every eligible table**. Eligible means the table contains every column and filter the query uses.

| Table | Grain | Holds | Pick when |
|---|---|---|---|
| `order_events_hourly` | hour x account x partner | orders, grossAmount, payoutAmount | Only those columns/filters (account, partner, date, hour). Fastest. Checked first |
| `order_stats_monthly` | month x many dims | all measures as states | Date group is month/quarter, or the interval is >= 1 month without a finer date column |
| `order_stats_yearly` | year x many dims | same | Date group is year, or the interval is whole years |
| `order_events_margin_history` | hour x account x partner x owner id | orders, amounts | Date group `history` (owner as of insert time) |
| `order_events` | raw | everything | Anything the above lack (day/week/hour grain, geo, product, discount-aware margin...) |

Rules:

- A coarser table is only valid if the requested period boundaries align with its grain. Monthly tables cannot
  answer 5-14 March; switch to them only when the interval is whole months/years and the date column
  is not finer. `[project]` Monthly/yearly buckets built from `event_date` carry no per-account timezone shift, so
  timezone-shifted reports need raw or hourly.
- The metric must compile for the chosen table. Raw uses `SUM(x)`, aggregated uses `sumMerge(x)` or
  `finalizeAggregation(x)`. This is why a metric belongs in one registry compiled per table and why a
  domain test "every metric resolves for every storage table that has its base measures" is required.
- Adding a table or changing selection logic needs a **golden parity check**: run the same report from raw and
  from the aggregate and compare totals (see `examples.md`, "Parity check"). Float32 sums can differ in the last
  digits between tables; compare with a tolerance, not equality, and round as the report does.
- Do not let hard-coded account-id lists diverge between tables: a change to one column-expression copy must be
  made in all copies or the same report returns different numbers by table.

## 7. Inserting data

- Insert in batches (10K-100K rows per insert) in `Native` or `JSONEachRow`; many tiny inserts create too many
  parts (`insert-batch-size`, `insert-async-small-batches`). Every insert also runs every MV on that table.
- Seeders should generate rows in memory and insert in large chunks; a realistic seed covers ~14 months.
- Dictionary-dependent seeds: create MySQL reference data first, commit it, `SYSTEM RELOAD DICTIONARIES`
  (or a test helper that reloads dictionaries), then insert statistics, because MV
  `dictGet` calls are evaluated at insert time.

## 8. No UPDATE / DELETE thinking

ClickHouse is append-oriented. `ALTER TABLE ... UPDATE/DELETE` are heavy asynchronous mutations that rewrite
parts (`insert-mutation-avoid-update`, `insert-mutation-avoid-delete`).

- A correction is a new fact: insert a compensating row (negative amounts) or a replacement version in a
  `ReplacingMergeTree` keyed for it. Summing tables then absorb it.
- A rename or reassignment is a **reference data** change in MySQL; ClickHouse picks it up via the dictionary. Do
  not rewrite statistics rows for it. This is the reason statistics store ids.
- Dropping old data: `DROP PARTITION` (cheap), not `DELETE`. Lightweight `DELETE FROM` exists but is a last resort.
- Rebuilding an aggregate: `TRUNCATE` the target and `INSERT INTO ... SELECT` from raw, or create a new table,
  fill it, and swap names (`EXCHANGE TABLES`).

## 9. Safe SQL from PHP

Client strings, identifier allowlists, operators and the access-scope rule are in
[laravel-best-practices](../laravel-best-practices/SKILL.md) section 1. ClickHouse-specific syntax only:

- Server-side parameters: placeholders `{name:Type}` in the query, values sent as `param_name` (HTTP) - or the
  client's native-parameter binding (`smi2/phpclickhouse` supports native query parameters).
  Example: `WHERE partnerId IN {ids:Array(UInt32)} AND event_date >= {from:Date}`.
- Identifiers (column and table names) cannot be parameters.
- The query builder escapes bound values but `selectRaw`, `whereRaw` and column-expression strings are raw
  SQL: they must come from constants in code only.
- Ids are `UInt32/UInt64`: cast request ids to `int` in the DTO before they reach the builder.

## 10. Testing against a real ClickHouse

- Feature tests hit a real server: a test trait recreates a dedicated test database once and truncates statistics
  before each test. Do not mock ClickHouse for SQL correctness; mocks cannot catch `sumMerge`, dictionary or view
  errors.
- Test setup order (`DatabaseTruncation` instead of transactions, a helper that reloads dictionaries after MySQL rows
  exist) is owned by [phpunit-testing](../phpunit-testing/SKILL.md) section 4. Do not duplicate it here.
- Assert against hand-computed expected values from a tiny dataset (2-3 rows), not against "whatever the query
  returned". Include: an account on both sides of a trade, a renamed account, a loss-making account, a discount rule,
  and a zero-amount row (divisor guard).
- Add a **schema test** per object: every MV target gets rows after one insert; every dictionary resolves a known id
  to a known name; every `dictGet` used in an expression or the MetricRegistry names an existing dictionary and
  attribute.
- Parity tests: the same report over the same data from raw and from each aggregate must match (section 6).

## 11. Agent query safety

For ad-hoc queries an agent (or a person in a console) runs against the dev ClickHouse. Adapted from the official rule
`agent-query-safety` (see `references.md`). Setting names checked against the ClickHouse 24.8 settings list.

- Every exploratory query has `LIMIT` (start at 100-1000). `LIMIT` alone does not stop a full scan: also cap the scan.
- Bound the scan with `max_rows_to_read` or `max_bytes_to_read` (0 = unlimited by default, so set them explicitly).
- Set `max_execution_time` (for example 30 s) together with `timeout_before_checking_execution_speed = 0`. With the
  default grace period a query gets about 10 s before the check applies, so the time limit is not a strict wall clock.
- `max_estimated_execution_time` rejects a query whose projected runtime is too long before it does the work.
  `max_result_rows` with `result_overflow_mode = 'break'` caps output, but only to the next block boundary.
- Limits are checked per block, so a query can overshoot slightly.
- Filter on the ORDER BY prefix and the date/partition column; no `SELECT *` on the raw table without a
  date filter, `LIMIT` and scan caps.
- Go narrow to wide: `count()` for one day, then `LIMIT 10`, then the real aggregate. `EXPLAIN ESTIMATE` shows scan size.
- Per-query `SETTINGS` apply only if the author remembers them. The fence is the ClickHouse user: a settings profile
  plus `readonly` on the account used for ad-hoc queries (and for the app's report queries), and quotas for many small
  queries.

```sql
SELECT partnerId, sum(orders) AS total_orders
FROM order_events
WHERE event_date >= today() - 7
GROUP BY partnerId
ORDER BY total_orders DESC
LIMIT 100
SETTINGS max_execution_time = 30, max_rows_to_read = 1000000000, timeout_before_checking_execution_speed = 0
```

## Checklist before you finish a ClickHouse change

1. ORDER BY, partitioning and engine chosen up front and justified in the PR (cite the rule).
2. New dictionaries keyed by id, `UInt64`, with a LIFETIME and a source user with read-only access.
3. Every `-State` has a matching `-Merge` on read; no `FINAL` on Summing/Aggregating tables.
4. Ratios computed from sums with a zero guard; totals recomputed from base measures.
5. Same numbers from every eligible source table (parity test).
6. No client string reaches SQL except as a bound parameter or via an allowlist.
7. Feature test on a real ClickHouse with hand-computed expectations.
8. Numbers on the seed unchanged, or an approved spec lists the change.

More worked SQL: `examples.md`. Sources: `references.md`.

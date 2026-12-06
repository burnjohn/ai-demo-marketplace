# ClickHouse examples

All SQL targets ClickHouse 24.8. Run read-only probes against a local or dev server (default HTTP port 8123). Create scratch objects in a throwaway database, never in the application's own one.

## Weighted ratio from sums

```sql
-- Margin % per month: sum first, divide once. Never avg(margin).
SELECT
    toStartOfMonth(event_date)                             AS month,
    sum(grossAmount)                                       AS grossAmount,
    sum(grossAmount) - sum(payoutAmount)                   AS margin,
    if(sum(grossAmount) = 0, 0,
       round((sum(grossAmount) - sum(payoutAmount)) / sum(grossAmount) * 100, 2)) AS marginPct
FROM order_events
GROUP BY month
ORDER BY month;
```

Same over an aggregating table (`sumMerge` on each state column):

```sql
SELECT
    month,
    sumMerge(grossAmount) AS grossAmount,
    if(sumMerge(grossAmount) = 0, 0,
       round((sumMerge(grossAmount) - sumMerge(payoutAmount)) / sumMerge(grossAmount) * 100, 2)) AS marginPct
FROM order_stats_monthly
GROUP BY month
ORDER BY month;
```

Total row: recompute from base measures of all rows, not from the displayed percentages.

## Names after aggregation, ids in storage

```sql
-- Target shape (dictionaries keyed by id)
SELECT
    partnerId,
    dictGetString('partner', 'name', toUInt64(partnerId)) AS partner,
    sum(grossAmount) AS revenue
FROM order_events
WHERE event_date >= {from:Date} AND event_date < {to:Date}
GROUP BY partnerId
ORDER BY revenue DESC
LIMIT 20;
```

Group by `partnerId` and resolve the name last. A rename in MySQL then changes only `partner`.

Legacy two-hop lookup keyed by name (do not copy into new code):

```sql
dictGetUInt64('partner_by_name', 'owner_id',
              tuple(dictGetString('partner', 'name', toUInt64(partnerId))))
```

## Target dictionary shape keyed by id

```sql
CREATE DICTIONARY IF NOT EXISTS account
(
    id     UInt64,
    name   String DEFAULT 'Unknown'
)
PRIMARY KEY id
SOURCE(MYSQL(host '{{host}}' port {{port}} user '{{user}}' password '{{password}}'
             db '{{database}}' table 'accounts'
             invalidate_query 'SELECT max(updated_at) FROM accounts'))
LIFETIME(MIN 30 MAX 60)
LAYOUT(FLAT());
```

`invalidate_query` returns a single value; the dictionary reloads only when it changes. It needs a column that
always changes on update (`updated_at`). Hard deletes do not move `max(updated_at)`: use a soft-delete flag or
accept the next full reload (no `invalidate_query`).

## State and merge, one level and two levels

```sql
-- level 1: raw -> monthly states
sumState(payoutAmount) AS payoutAmount   -- target column: AggregateFunction(sum, Float32)

-- read
SELECT month, sumMerge(payoutAmount) FROM order_stats_monthly GROUP BY month;

-- level 2 (cascade): monthly states -> yearly states; use the *MergeState* combinator
sumMergeState(payoutAmount) AS payoutAmount   -- NOT sumState(payoutAmount)

-- level 2 into a plain Summing target
sumMerge(payoutAmount) AS payoutAmount    -- target column: Float64 in a SummingMergeTree
```

## Cascade probe (verify cascade behaviour in a scratch database)

```sql
CREATE DATABASE probe;
CREATE TABLE probe.raw (d Date, id UInt32, v UInt32) ENGINE = MergeTree ORDER BY (d, id);
CREATE MATERIALIZED VIEW probe.m1
  ENGINE = AggregatingMergeTree ORDER BY (m, id)
  AS SELECT toStartOfMonth(d) AS m, id, sumState(v) AS v FROM probe.raw GROUP BY m, id;
CREATE MATERIALIZED VIEW probe.m2
  ENGINE = AggregatingMergeTree ORDER BY (y, id)
  AS SELECT toStartOfYear(m) AS y, id, sumMergeState(v) AS v FROM probe.m1 GROUP BY y, id;

INSERT INTO probe.raw VALUES ('2026-03-05', 1, 10), ('2026-04-09', 1, 5);
SELECT y, id, sumMerge(v) FROM probe.m2 GROUP BY y, id;   -- expect 15
DROP DATABASE probe;
```

If `m2` stays empty, record the exact version (`SELECT version()`) and the DDL before drawing conclusions. If it
works, any "cascades do not trigger" note in your docs is wrong for the cause that was observed.

## Parity check (raw vs aggregate)

```sql
SELECT
  (SELECT round(sum(grossAmount), 2) FROM order_events
     WHERE event_date >= '2026-01-01' AND event_date < '2026-04-01') AS raw_total,
  (SELECT round(sumMerge(grossAmount), 2) FROM order_stats_monthly
     WHERE month >= '2026-01-01' AND month < '2026-04-01') AS monthly_total,
  abs(raw_total - monthly_total) <= 0.0001 * greatest(1, abs(raw_total)) AS ok;
```

Float32 sums can differ slightly; pick a tolerance in a spec and test it. Repeat per metric and per eligible table.

## Dictionary health probes

```sql
SELECT name, status, element_count, loading_duration, last_exception
FROM system.dictionaries WHERE database = currentDatabase();

SYSTEM RELOAD DICTIONARY partner;      -- after changing MySQL data in a test
SELECT dictGet('discount_rules', 'rate', toUInt64(1));
SELECT dictHas('discount_rules', toUInt64(999));  -- 0 for unknown id
```

## Parameterized query (HTTP)

```bash
curl -s -u app_user:secret 'http://localhost:8123/' \
  --data-urlencode 'query=SELECT sum(grossAmount) FROM order_events WHERE partnerId = {id:UInt32} AND event_date >= {from:Date}' \
  --data-urlencode 'param_id=7' --data-urlencode 'param_from=2026-01-01'
```

Identifiers cannot be bound. Map a client field name to an expression through an allowlist.

## Backfill a new materialized view

```sql
-- 1. create the MV (applies to new inserts only)
-- 2. backfill history from raw into the same target, in bounded windows
INSERT INTO order_stats_monthly
SELECT ... FROM order_events
WHERE event_date >= '2025-01-01' AND event_date < '2025-02-01';
```

Pause or coordinate live inserts during the window so a row is not counted twice (once via the MV, once via backfill).

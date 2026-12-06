# What an INSIGHTS entry has to look like

The bar: **an agent reading this cold, with no memory of the session, knows exactly what to do or avoid.** If
knowing it wouldn't change what the agent does, it isn't an entry.

## The test, in four questions

| | |
|---|---|
| **Specific** | Names a file, function, table or observed behavior, not a topic. |
| **Reusable** | A *future* session benefits, not just the one that found it. |
| **Actionable** | It changes a decision. If it changes nothing, skip it. |
| **Dated** | `### YYYY-MM-DD — short title`, so staleness is visible later. |

## Not entries

- ❌ "ClickHouse is tricky with joins": a topic, not a lesson.
- ❌ "Be careful with caching": changes no decision.
- ❌ "The transformer pivots rows into periods": obvious from the code.
- ❌ "Renamed a variable in `ReportTable.vue`": one-off, no future value.
- ❌ "Always validate user input": general best practice, which already lives in a security skill or the project's docs.

## Entries in the shape we want

Illustrative entries for a generic Laravel + ClickHouse + Vue project. Reuse the shape.

✅ **A trap the tests won't catch**: *backend, What doesn't work*

> ### 2026-12-01 — Report cache key ignores granularity and paging
> `ReportFiltersDTO::getCacheKey()` (`app/Reports/ReportFiltersDTO.php:117`) hashes `toArray()`, which
> omits `dateGroup`, `page` and `perPage`. With caching on, a *by day* request can return a cached *by month*
> result. Any new request field that changes the result must be added to `toArray()`, with a test that two
> requests differing only in that field get different keys.

Why it works: it names the exact method, the missing fields, the visible symptom and the rule for next time.

✅ **A mechanism that explains a strange-looking choice**: *database, Codebase patterns*

> ### 2026-12-01 — Tests truncate MySQL instead of using transactions
> ClickHouse dictionaries read MySQL over their own connection, so they cannot see rows from an uncommitted test
> transaction. That is why `tests/Concerns/InteractsWithClickHouse.php` uses `DatabaseTruncation`. Create MySQL
> rows first, then call `insertFixtureRows()`, which reloads the dictionaries. Never switch these tests to
> `RefreshDatabase` or `LazilyRefreshDatabase`.

Why it works: it explains *why*, so a future agent doesn't "fix" it, and it gives the order of operations.

✅ **A business rule hiding in the UI**: *frontend, Open questions*

> ### 2026-12-01 — Loss-making accounts are filtered out on the client
> `ReportTable.vue:761` and `ReportTableByRegion.vue:605` always add `profit > 0`, so loss-making
> accounts disappear from the table *and* from Total. This is unconfirmed as intended (decision pending, ask the
> product owner). Do not remove it in passing; do not copy it into new views.

Why it works: it records the location and the consequence, and it says who decides, so the next agent neither
"fixes" it silently nor spreads it.

## Adding an entry without clobbering the file

The file only ever grows between retros. Existing entries are other sessions' work.

1. **Read the whole file first.** Editing from a partial read is how content gets dropped and duplicates get
   written.
2. **Insert with `Edit`, never `Write`.** `Edit` fails loudly when its anchor doesn't match uniquely, which is
   exactly the safety you want.
3. **Anchor on the section heading.** Each heading appears once:

```
old_string:   ## What doesn't work

new_string:   ## What doesn't work

              ### 2026-12-02 — <title>

              <entry>
```

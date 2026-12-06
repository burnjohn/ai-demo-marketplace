---
name: mysql-table-design
description: Design MySQL 8 reference-data tables and Laravel 12 migrations - InnoDB, keys, indexes, utf8mb4, lookup tables vs enums, soft delete, and an id-keyed accounts / merchant_profiles / partner_profiles model that feeds ClickHouse dictionaries.
when_to_use: Use when adding or changing a MySQL table, migration, factory or reference-data seeder; modelling accounts, profiles, owners or discount rules; deciding enum vs lookup table or soft vs hard delete; making a table a ClickHouse dictionary source (ids, updated_at, invalidate_query); writing seed cases. NOT for ClickHouse tables, views or queries - that is clickhouse-best-practices. NOT for PHP layering or access rules - that is onion-architecture.
version: 1.0.0
---

# MySQL table design (MySQL 8.0, Laravel 12)

MySQL holds **reference data that people edit**: accounts, profiles, owners, discount rules. ClickHouse holds
statistics and reads this data through dictionaries keyed by id. Assumed stack: `mysql:8.0` (usually in Docker
Compose), Laravel migrations, factories and seeders. The project's AGENTS.md says where migrations and seeders live.

The examples use a multi-tenant order-reporting app: an `accounts` table (one row per real-world organization), two
per-side profiles (`merchant_profiles`, `partner_profiles`), `stores` that belong to a merchant profile, and
`discount_rules`.

Sections marked **Target** describe the model to aim for. They are a description, not a migration plan: each step
becomes its own feature spec.

## 1. A typical legacy schema in one table

| Table | Role | Notes |
|---|---|---|
| `users` | Internal staff (`role`: account manager / sales) | Dictionary `staff` |
| `merchant_accounts`, `partner_accounts` | One row per organization **per side**, `name` unique | Dictionaries keyed by **name** (legacy) |
| `stores` | Sales channels; **id is the `storeId` in ClickHouse statistics**; link to the account by an `account_name` string | Dictionary `store` |
| `discount_rules` | Discount rules (`id`, `name`, `rate`) | Dictionary `discount_rules`, joined by a rule id column |

Legacy problems the target model removes: links by **name string** (`account_name` indexed, not a foreign key), the
same real organization duplicated in both side tables with no link, `status` as free `string`, `country` as
`string(3)` with no check.

## 2. Target model (ids, one account, two sides)

```
accounts             id PK, name, country, created_at, updated_at, (deleted_at | status)
merchant_profiles    id PK, account_id FK -> accounts.id, owner_id FK -> users.id NULL,
                     status, tier, onboarded_at, lost_at, ...
partner_profiles     id PK, account_id FK -> accounts.id, (same per-side attributes), commission_rate, ...
stores               id PK (= storeId in statistics), merchant_profile_id FK, name, region, ...
account_links        confirmed link between a merchant and a partner profile when they are separate
                     records of the same organization (see below), confirmed_by, confirmed_at
users                id PK, name, email, role
discount_rules       id PK, name, rate
```

Principles ("ids, not names"):

- **Identity by id.** Every relation, in MySQL and in ClickHouse, is by id. `name` is display data only; renaming an
  account changes one row and nothing else.
- **One account, two sides.** An `accounts` row can have a merchant profile, a partner profile or both. When the
  same business exists as two separate records, the **link is stored explicitly and confirmed by a person**
  (`account_links` or a shared `account_id`); name matching only *suggests* links (a `SuggestLinks` use case). Never
  merge two accounts because the names are similar: seed data should deliberately contain a name that differs only in
  spelling.
- **Per-side attributes.** Owner, status, tier, onboarding and loss dates belong to the profile (side), not the
  account. An account-level report must say which side an attribute comes from. If the spec leaves open which owner to
  show for an account on both sides, do not decide it in a schema; keep both per profile.
- **Stores belong to profiles**, and their auto-increment ids are the ids that statistics carry (`storeId`).
  Never renumber or reuse them: historical statistics point at them.
- Open questions deserve a written answer before a constraint: can one account have several merchant profiles? Do not
  add a unique constraint on `(account_id)` in a profile table or forbid it until that is answered; model profiles as
  their own rows with their own ids.
- Table names: plural snake_case, English, domain language (`merchant_*` / `partner_*` for the two sides).

## 3. InnoDB, keys, types

- Engine **InnoDB** (MySQL 8 default). Foreign keys exist only in InnoDB. Parent and child must both be InnoDB.
- Primary key: `id` `BIGINT UNSIGNED AUTO_INCREMENT` (Laravel `$table->id()`). Short, monotonic, and it is the
  `UInt64` key ClickHouse dictionaries want. ClickHouse `FLAT` layout needs a dense `UInt64` key
  (`max_array_size` default 500000): auto-increment ids fit.
- Foreign key columns must match the parent type exactly, including sign and size:
  `$table->foreignId('account_id')->constrained()` creates `unsignedBigInteger` pointing at `accounts.id`.
  A mismatch fails with error 3780/1215. Referenced columns need an index (InnoDB creates the child side).
- Referential actions (InnoDB): `RESTRICT`/`NO ACTION` (default, rejects the parent change), `CASCADE`,
  `SET NULL` (column must be nullable). `SET DEFAULT` is rejected by InnoDB.
  - Parent to owned children (account -> profiles): `restrictOnDelete()` or soft delete; do **not** cascade away
    profiles that statistics reference.
  - Optional pointer (profile -> owner user): `nullOnDelete()` with a nullable column.
- Types: `string` -> `VARCHAR(255)`; use `string('col', N)` when the domain has a limit. `boolean` -> `TINYINT(1)`.
  Money and rates: `decimal(p, s)`, never `float`. Percent as `unsignedTinyInteger` (for example `commission_rate`) or `decimal`.
  Dates: `dateTime` for instants (store UTC), `date` for calendar days. Use `timestamps()` on every table
  (`created_at`, `updated_at`).
- `NOT NULL` by default; nullable only when "unknown" is a real state (`lost_at`, `owner_id`). Put the default in
  the migration when it has business meaning.
- JSON column only for opaque settings (for example a `text` column holding JSON preferences). Anything you filter
  or join on gets its own column.
- Charset/collation: **utf8mb4** everywhere (`utf8` is a deprecated alias of utf8mb3 in 8.0 and cannot store
  supplementary characters). MySQL 8 default collation for utf8mb4 is `utf8mb4_0900_ai_ci`
  (accent- and case-insensitive). So `unique('name')` treats "Cafe" and "CAFÉ" as equal; decide that on purpose.
  Laravel's default connection already sets utf8mb4; do not override per table without a reason.

## 4. Indexes

- Index every foreign key (MySQL creates one if you do not) and every column used in a frequent `WHERE`/`JOIN`.
- Composite index order: equality columns first, then range, selective first; the leftmost prefix is usable.
- Unique constraints encode business rules, not only performance: `unique(account_id)` per side if exactly one
  profile per side is a rule; unique `(merchant_profile_id, name)` for stores.
- Index names: let Laravel generate (`table_col_index`) unless over 64 chars (MySQL identifier limit).
- Do not index low-selectivity flags alone (`boolean`).
- Check with `EXPLAIN` on realistic row counts. Reference data is small (hundreds of rows); correctness of keys
  matters more than index tuning here.

## 5. Enums vs lookup tables, soft vs hard delete

- **Enum vs lookup.** Status and priority are fixed vocabularies the code must switch on: store as `string`/`varchar`
  validated by a PHP backed enum (for example `App\Enums\AccountStatus`, `UserRole`) with a `CHECK` constraint
  (MySQL 8.0.16+ enforces CHECK) when you want the DB to guard it. A native MySQL `ENUM` makes adding a value an
  `ALTER TABLE`; avoid it. Use a **lookup table** only when users add or edit the values, they carry attributes (a
  label, an order), or other tables reference them by id.
- Role names are code concepts: enum in PHP, string in the DB.
- **Soft vs hard delete.** Statistics reference these ids forever, so a hard delete of an account, profile or
  store orphans history and breaks dictionary lookups (names fall back to defaults). Default: do not delete
  referenced reference data. Prefer a `status` (`lost`, `inactive`) plus `lost_at` (a domain concept) or `deleted_at` via `softDeletes()`. Hard delete only for rows no statistic can reference (a draft
  account with no stores) and with `restrictOnDelete()` as the safety net.
- A soft-deleted row is still in the table, so a ClickHouse dictionary reading the table still sees it and names keep
  resolving. Decide per dictionary whether to `where 'deleted_at IS NULL'` (hides the name from history) -
  usually do **not** filter.

## 6. Laravel 12 migration conventions

- One table per migration, file `YYYY_MM_DD_HHMMSS_create_<table>_table.php`, anonymous class
  `return new class extends Migration`. Always implement a working `down()` (`Schema::dropIfExists`).
- Create tables in dependency order (users -> accounts -> profiles -> stores). Timestamps in file names set the
  order.
- **Never edit a migration that has run in a shared environment.** Add a new migration. For a throwaway sample database that is rebuilt
  from scratch you may rewrite, but say so in the spec.
- Foreign keys: `foreignId('x_id')->constrained()` (table inferred from the name) or
  `->constrained('accounts')`, then `->restrictOnDelete()` / `->nullOnDelete()` / `->cascadeOnDelete()`.
- Changing a column (`->change()`): Laravel 11+ requires you to **restate every modifier** you want to keep
  (nullable, default, ...); anything omitted is dropped. Renaming/changing columns on a big table is a table
  rebuild; check the lock time.
- Data changes (backfills, ids from names) are separate migrations or seeders, not mixed with DDL, and are
  idempotent and re-runnable on the seed.
- Do not put reference data in migrations unless the application cannot run without it (fixed vocabularies).
  Sample data goes in seeders.
- Factories produce valid rows for tests (an account, a profile, stores); tests create
  reference data with factories, and `DatabaseTruncation` cleans MySQL (not transactions: ClickHouse reads MySQL on a
  separate connection and cannot see uncommitted rows).
- Mass assignment: models declare `$fillable`/guarded; enums cast via `casts()`.

## 7. Feeding ClickHouse dictionaries

How a MySQL table becomes a ClickHouse dictionary (the dictionary DDL lives with the other ClickHouse DDL):

- The dictionary `SOURCE(MYSQL(... db ... table '...'))` runs a `SELECT` of the dictionary's columns against the
  table; **column names in the dictionary must equal MySQL column names**, and an attribute cannot be renamed
  in ClickHouse only. Renaming a MySQL column breaks the dictionary at the next reload (it keeps the old data and
  logs an error in `system.dictionaries.last_exception`).
- **Key = MySQL primary key id** (`UInt64`). Keep auto-increment ids; never recycle them. Use `UInt64` on both
  sides, not `UInt32` (mixing them forces different `dictGet*` calls).
- **Refresh.** `LIFETIME(MIN a MAX b)` is in seconds with a random reload time in the window. Config
  `CLICKHOUSE_DICTIONARY_LIFETIME_MIN/MAX` (30/60) makes edits visible within about a minute. For cheaper reloads
  add `invalidate_query 'SELECT max(updated_at) FROM <table>'` to the MySQL source: the dictionary reloads only
  when the value changes. That requires the table to have `updated_at` maintained on every change
  (`timestamps()` does; raw `DB::table()->update()` and bulk queries do **not** touch it unless you set it).
  `update_field` loads only changed rows, but misses hard deletes, which is one more reason to soft-delete.
- A dictionary shows **defaults for a missing key** (names like 'Unknown'). Deleting or never inserting an account
  therefore shows up as a default label in reports, not an error. Cover it in a test.
- MySQL access for ClickHouse: a dedicated read-only MySQL user (`SELECT` on the reference schema), credentials
  from env, never in committed DDL.
- Statistics store **ids only** (`storeId`, `partnerId`, rule id, owner ids). Anything people rename
  (account name, owner name) must be resolved through dictionaries at query time.
- Data that ClickHouse **freezes at insert time** via `dictGet` inside a materialized view (owner ids in
  a history table) is not corrected by later MySQL edits. If the business wants "current
  owner", resolve at query time instead.

## 8. Seed requirements (the seed is part of the product)

The seed should contain, and schema tests should check:

| Case | Why |
|---|---|
| >= 5 accounts on **both** sides | One-row-per-account report; sold + bought + balance |
| One **renamed** account (same id, new `name`, history unchanged) | Proves ids not names; dictionary refresh shows the new name for old statistics |
| One account whose name differs only in **spelling** from another (for example "Acme Media" vs "ACME Media Inc.") that is a **different** account, or an unconfirmed suggested link | Proves links are explicit and confirmed, not guessed |
| A **loss-making** account (`grossAmount < payoutAmount`) | Loss-making filter, negative margin, share charts |
| A discount rule referenced by statistics | Margin calculations that deduct the discount |
| Accounts with statuses active / passive / lost / unactivated; one profile without an owner | Filter and "n/a" owner cases |
| An account with 1 to 3 stores in different regions | Store-level reports |

Seeding rules:

- Deterministic: seed the RNG (`mt_srand(2026)` in the reference-data seeder). Numbers on the seed must not change
  without an approved spec (golden snapshots).
- Fictional names only. No real companies, people or domains.
- Order: users -> rules -> accounts -> profiles -> stores -> **commit** -> reload dictionaries -> statistics.
  Statistics generation reads store ids, so ids must be stable across re-seeds.
- The renamed-account case needs two states: the seed creates the account with its current name; the
  statistics were generated under the same id, so only the label changed. A test renames an account, reloads the
  dictionary and asserts the old statistics now show the new name, while totals stay equal.

## 9. Checklist

1. Ids everywhere; no relation by name; `name` is display data.
2. InnoDB, `utf8mb4`, bigint unsigned PK and FK, FK type equals parent type.
3. Delete policy chosen: restrict/soft delete for anything statistics can reference.
4. `timestamps()` on any table that is a dictionary source (`updated_at` for `invalidate_query`).
5. Enum in PHP + string column (+ `CHECK`), lookup table only when users edit the values.
6. New migration, never an edit of a run one; working `down()`.
7. Dictionary column names equal MySQL column names; dictionary key `UInt64` = PK.
8. Factory and seed updated; seed contains every case in section 8; schema tests green.
9. Numbers on the seed unchanged, or an approved spec lists the change.

Sources: `references.md`. Worked DDL: `examples.md`.

# MySQL examples

## Target tables (Laravel 12)

```php
Schema::create('accounts', function (Blueprint $table) {
    $table->id();
    $table->string('name');                     // display data only
    $table->string('country', 3)->nullable();   // ISO 3166-1 alpha-3
    $table->timestamps();                       // updated_at feeds dictionary invalidate_query
    $table->index('name');                      // lookups and suggestions, not an identity
});

Schema::create('merchant_profiles', function (Blueprint $table) {
    $table->id();
    $table->foreignId('account_id')->constrained()->restrictOnDelete();
    $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
    $table->string('status');                   // App\Enums\AccountStatus, validated in PHP
    $table->string('tier')->nullable();         // high | medium | low
    $table->dateTime('onboarded_at')->nullable();
    $table->dateTime('lost_at')->nullable();
    $table->timestamps();
});

Schema::create('stores', function (Blueprint $table) {
    $table->id();                               // this id is "storeId" in ClickHouse statistics: never reuse
    $table->foreignId('merchant_profile_id')->constrained()->restrictOnDelete();
    $table->string('name');
    $table->string('region');
    $table->boolean('marketplace')->default(false);
    $table->timestamps();
    $table->unique(['merchant_profile_id', 'name']);
});
```

`partner_profiles` mirrors `merchant_profiles` (plus `commission_rate` as `unsignedTinyInteger`).

## Optional CHECK on a vocabulary (MySQL 8.0.16+)

```php
DB::statement("ALTER TABLE merchant_profiles ADD CONSTRAINT merchant_profiles_status_check
               CHECK (status IN ('active','passive','lost','unactivated'))");
```

## Changing a column in Laravel 11/12

```php
Schema::table('accounts', function (Blueprint $table) {
    // restate every modifier you want to keep; omitted ones are dropped
    $table->string('name', 191)->nullable(false)->change();
});
```

## Matching ClickHouse dictionary

```sql
CREATE DICTIONARY IF NOT EXISTS account
(
    id      UInt64,
    name    String DEFAULT 'Unknown',
    country String DEFAULT ''
)
PRIMARY KEY id
SOURCE(MYSQL(host '{{host}}' port {{port}} user '{{user}}' password '{{password}}'
             db '{{database}}' table 'accounts'
             invalidate_query 'SELECT max(updated_at) FROM accounts'))
LIFETIME(MIN {{lifetime_min}} MAX {{lifetime_max}})
LAYOUT(FLAT());
```

Column names in the dictionary equal the MySQL columns. `invalidate_query` works because `timestamps()` keeps
`updated_at` current. A bulk `DB::table('accounts')->update([...])` does not: set `updated_at` yourself.

## Read-only checks against a local database

```bash
mysql -h 127.0.0.1 -P 3306 -u app_user -p app_db -e "
  SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();
  SHOW CREATE TABLE merchant_accounts\G"
```

```sql
-- organizations present on both sides in a legacy schema, matched by name (suggestion only, never a link)
SELECT m.name FROM merchant_accounts m JOIN partner_accounts p ON p.name = m.name;
```

## Seed test sketch

```php
public function test_renamed_account_keeps_history(): void
{
    $account = Account::factory()->create(['name' => 'Old Name']);
    $this->insertStatistics([['storeId' => $store->id, 'grossAmount' => 100]]);

    $account->update(['name' => 'New Name']);        // touches updated_at
    $this->reloadDictionaries();

    $rows = $this->report(groupBy: 'account');
    $this->assertSame('New Name', $rows[0]['account']);
    $this->assertEquals(100, $rows[0]['grossAmount']);
}
```

# Security Examples

Unsafe / safe pairs for [SKILL.md](SKILL.md). The unsafe ones are modeled on common real-world mistakes.

---

## 1. Field name from the client reaches a raw expression

### Unsafe (a typical query-builder wrapper)

```php
// rules(): 'filters.*.field' => ['required', 'string']
foreach ($dto->getFilters() as $filter) {
    $query->where($filter->getField(), $filter->getOperator(), $filter->getValue());
}

// Builder::where(): an unmapped string becomes raw SQL
$mappedColumn = ! empty($this->mappedColumns[$column])
    ? new Expression($this->mapColumn($column, false))
    : new Expression($column);          // <- attacker-controlled
```

Request: `filters: [{ "field": "1=1 OR dictGetString('tenants','name',toUInt64(tenantId))", "operator": "=", "value": "x" }]`.
The value is escaped; the **field** is not. The same applies to `columns[]` and `orderField`.

### Safe

```php
// Domain/Reporting/ReportDefinition.php: closed sets
public function filterFor(string $id): FilterDefinition
{
    return $this->filters[$id] ?? throw UnknownField::named($id);     // -> 422
}

// Presentation: Form Request rules
'filters' => ['array', 'max:20'],
'filters.*.field' => ['required', Rule::in($definition->filterIds())],     // or validate in the domain
'filters.*.operator' => ['required', Rule::enum(FilterOperator::class)],
'orderField' => ['nullable', Rule::in($definition->orderableIds())],
'orderDirection' => ['nullable', Rule::in(['asc', 'desc'])],

// Infrastructure: id -> SQL from a fixed map; values bound
$sql = $this->columnMap[$filter->id()];            // constant fragment owned by the compiler
$bindings[] = $filter->value();                    // typed, never concatenated
```

---

## 2. Scope from the request instead of the Actor

### Unsafe

```php
$tenantId = $request->input('tenantId');                  // a tenant user sends someone else's id
$query->where('tenantId', $tenantId);
```

### Safe

```php
// Access policy (Domain): the tenant scope is a property of the Actor
$query = ReportQuery::from($request)->scopedTo($actor->tenantScope());

// request filters that name a tenant are rejected for external roles
if ($actor->role() !== Role::Internal && $request->filtersOnTenant()) {
    throw ScopeOverrideAttempt::by($actor);                // 403
}
```

Test:

```php
public function test_tenant_cannot_read_other_tenant_via_filter(): void
{
    $this->actingAsTenantUser(tenantId: 1);

    $this->postJson('/api/v1/reports/by-tenant', ['filters' => [['field' => 'tenantId', 'operator' => '=', 'value' => 2]]])
        ->assertStatus(403);
}
```

---

## 3. Internal-only metric to an external role

### Unsafe

```php
$rows = $store->run($request);                              // selects profit, margin
if ($actor->role() === Role::Tenant) {
    foreach ($rows as &$row) { unset($row['profit']); }     // stripped after the fact; the export path forgot
}
```

Failure modes: the export, the totals row, `orderBy=profit`, and the cache all still carry or reveal it.

### Safe

```php
// Policy decides first; the store only sees permitted metrics
$query = $policy->authorize($actor, $request);              // throws MetricNotAllowed for 'profit' as a tenant user
$result = $store->run($query);
```

Role leak test (runs for every report, JSON and export):

```php
public static function roles(): array
{
    return [['tenant'], ['partner']];
}

#[DataProvider('roles')]
public function test_no_internal_only_key_in_response(string $role): void
{
    $this->actingAsRole($role, tenantId: 1);

    $json = $this->getJson('/api/v1/reports/summary')->assertOk()->json();

    foreach (['profit', 'netProfit', 'margin', 'share', 'internalCost'] as $forbidden) {
        $this->assertArrayNotHasKey($forbidden, $this->flattenKeys($json), "$role sees $forbidden");
    }
}
```

`flattenKeys` walks the whole structure, including per-period pivot keys like `2026-05__profit`; match by
suffix too.

---

## 4. A role switcher must be server-side and demo-only

### Unsafe

```php
// "Hide the profit column if role === tenant" in Vue only; API returns everything
// and/or:
$role = $request->header('X-Role', 'internal');             // defaults to full access
```

### Safe

```php
// AppServiceProvider
$this->app->bind(ActorResolver::class, function ($app) {
    return config('app.role_switcher')                      // false unless APP_ENV=demo
        ? $app->make(RoleSwitcherResolver::class)
        : $app->make(SessionActorResolver::class);
});

// boot(): fail closed
if (config('app.role_switcher') && $this->app->isProduction()) {
    throw new LogicException('Role switcher must be disabled in production.');
}

// config/app.php
'role_switcher' => env('APP_ENV') === 'demo',
```

Test: with the flag off, a request carrying `X-Demo-Role: internal` and no session returns 401.

---

## 5. Mass assignment

### Unsafe

```php
User::create($request->all());       // request carries role=internal, tenant_id=...
// or Model with: protected $guarded = [];
```

### Safe

```php
final class User extends Authenticatable
{
    protected $fillable = ['name', 'email'];
    protected function casts(): array { return ['password' => 'hashed']; }
}

$user->update($request->validated());     // validated() contains only the rules' keys
```

In `AppServiceProvider::boot()` for non-production: `Model::preventSilentlyDiscardingAttributes(! $this->app->isProduction());`

---

## 6. Raw SQL with a value, and with a column name

```php
// Unsafe
DB::table('tenants')->whereRaw("name = '{$request->name}'")->get();
DB::table('tenants')->orderBy($request->input('sort'))->get();

// Safe
DB::table('tenants')->whereRaw('name = ?', [$request->input('name')])->get();
$sort = ['name' => 'name', 'created' => 'created_at'][$request->input('sort')] ?? 'name';
DB::table('tenants')->orderBy($sort)->get();
```

---

## 7. Cache key without scope

```php
// Unsafe: tenant 2 gets tenant 1's cached report
Cache::remember(md5(json_encode($request->all())), 300, fn () => $store->run($query));

// Safe: key built from the *authorized query*, which already carries role + tenant scope
Cache::remember($query->cacheKey(), 300, fn () => $store->run($query));
```

`ReportQuery::cacheKey()` hashes report id, permitted metrics, dimensions, period, filters and the actor scope.

---

## 8. Fail-open policy

```php
// Unsafe
try { $query = $policy->authorize($actor, $request); }
catch (\Throwable) { $query = ReportQuery::from($request); }   // falls back to unscoped

// Safe: let it deny
$query = $policy->authorize($actor, $request);                  // exception -> handler -> 403/500, no data
```

---

## 9. CSV formula injection in an export

```php
private function cell(mixed $v): mixed
{
    return is_string($v) && $v !== '' && str_contains('=+-@', $v[0]) ? "'".$v : $v;
}
```

Applies to tenant names and other user-editable strings.

---

## 10. Sanctum SPA setup (when cookie sign-in is added)

```php
// bootstrap/app.php
->withMiddleware(function (Middleware $middleware): void {
    $middleware->statefulApi();
})
```

```js
// src/api/http.js
axios.defaults.withCredentials = true;
axios.defaults.withXSRFToken = true;
await axios.get('/sanctum/csrf-cookie');   // before POST /login
```

Plus `config/cors.php` with `supports_credentials => true` and an explicit `allowed_origins`, and
`config/sanctum.php` `stateful` limited to the SPA host. Routes: `->middleware('auth:sanctum')`.

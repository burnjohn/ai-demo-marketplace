# Vue 2.7 Examples

Before/after snippets for [SKILL.md](SKILL.md). Names are illustrative; keep the real ones from
the report config.

## 1. Business rule in the view -> explicit param

```js
// BAD (old style) -- the view decides profit > 0
dto.addFilter('profit', '>', 0);

// GOOD -- the user decides, the API applies; the default comes from a PDR on the server
const params = { from, to, groupBy, hideUnprofitable: filters.hideUnprofitable };
await api.runReport('sales-by-account', params);
```

## 2. Per-side duplication -> config

```js
// BAD: 12 near-identical `if (side === 'partner') ... if (side === 'merchant') ...` blocks

// GOOD: reports/salesByAccount/config.js -- the page is data
export default {
  id: 'sales-by-account',
  sides: ['merchant', 'partner'],          // one UI, one API param: side
  columns: [
    { key: 'name',   label: 'Account' },
    { key: 'sold',   label: 'Sold',   type: 'money' },
    { key: 'paidOut', label: 'Paid out', type: 'money' },
  ],
  filters: ['period', 'side', 'status', 'country', 'owner', 'hideUnprofitable'],
};
```

## 3. Event bus -> store

```js
// BAD
Vue.prototype.$eventBus = new Vue();
this.$eventBus.$emit('report:refresh');

// GOOD
const report = useSalesByAccountStore();
report.reload();
```

## 4. Filters/mixin formatting -> pure function

```js
// lib/format.js (pure, unit-tested)
const nf = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
export const formatNumber = (v) => (Number.isFinite(Number(v)) ? nf.format(Number(v)) : v);
```
```vue
<template #cell(sold)="{ value }">{{ formatNumber(value) }}</template>
```

## 5. Child mutating a prop -> event

```vue
<!-- BAD -->
<script>
export default { props: ['filters'], methods: { clear() { this.filters.status = null } } }
</script>

<!-- GOOD (<script setup>, Vue 2.7) -->
<script setup>
const props = defineProps({ value: { type: Object, required: true } })
const emit = defineEmits(['input'])             // v-model on a component = value + input in Vue 2
const clear = () => emit('input', { ...props.value, status: null })
</script>
```

Note: `defineProps`/`defineEmits` work in 2.7 `<script setup>`; `emits` is type-checking only in Vue 2.

## 6. Watcher cascade -> one action

```js
// BAD: watch selectedReportType { selectedOwner = null; selectedTier = null; ... }
// GOOD (store action)
actions: {
  setSide(side) {
    this.filters = { ...DEFAULT_FILTERS, period: this.filters.period, side };
  },
}
```

## 7. URL <-> store sync (vue-router 3)

```js
// stores/useReportQuery.js (sketch)
import { watch } from 'vue'        // Vue 2.7 exports watch
export function useReportQuery(route, router, store, { parse, serialize }) {
  store.setFilters(parse(route.query));                       // URL -> store on entry
  let t;
  watch(() => store.filters, (f) => {                         // store -> URL, debounced
    clearTimeout(t);
    t = setTimeout(() => {
      router.replace({ query: serialize(f) }).catch((e) => {
        if (e.name !== 'NavigationDuplicated') throw e;       // vue-router 3 rejects duplicates
      });
    }, 300);
  }, { deep: true });
  watch(() => route.query, (q) => store.setFilters(parse(q)));  // back/forward button
}
```

In vue-router 3.6 `router.replace` without callbacks returns a Promise, so catching
`NavigationDuplicated` is how the duplicate case is handled.

## 8. Large table: freeze + b-table sticky

```js
const rows = (await api.runReport(id, params)).rows;
this.rows = Object.freeze(rows);        // no per-field getters/setters on big payloads
```
```vue
<b-table
  :items="rows" :fields="fields" primary-key="accountId"
  sticky-header="70vh" no-border-collapse fixed small hover
  :busy="status === 'loading'" show-empty empty-text="No data for this period"
  caption="Margin by account" caption-top>
  <template #table-busy><div role="status">Loading...</div></template>
  <template #cell(profit)="{ value }">
    <span :class="value < 0 ? 'neg' : 'pos'">{{ value < 0 ? '-' : '+' }}{{ formatNumber(Math.abs(value)) }}</span>
  </template>
</b-table>
```
(`value < 0` only chooses a style and sign; no business rule.)

## 9. Pinia report store (option style)

```js
export const useSalesByAccountStore = defineStore('salesByAccount', {
  state: () => ({ filters: { ...DEFAULTS }, rows: [], totals: null, status: 'idle', error: null, _req: 0 }),
  getters: { isEmpty: (s) => s.status === 'ready' && s.rows.length === 0 },
  actions: {
    async load() {
      const req = ++this._req;                    // ignore stale responses
      this.status = 'loading';
      try {
        const res = await api.runReport('sales-by-account', this.filters);
        if (req !== this._req) return;
        this.rows = Object.freeze(res.rows); this.totals = res.totals; this.status = 'ready';
      } catch (e) {
        if (req === this._req) { this.error = e; this.status = 'error'; }
      }
    },
  },
});
```

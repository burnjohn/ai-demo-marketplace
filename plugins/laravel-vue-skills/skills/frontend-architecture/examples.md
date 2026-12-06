# Frontend Architecture Examples

Illustrative; keep the real names from your OpenAPI spec. See [SKILL.md](SKILL.md).

## 1. Adding a report = config + thin page

```js
// src/reports/sales-by-account/config.js
export default {
  id: 'sales-by-account',                 // the named report in the OpenAPI file
  title: 'Sales by account',
  columns: [
    { key: 'account', label: 'Account', type: 'text' },
    { key: 'sold',    label: 'Sold',     type: 'money' },
    { key: 'paidOut', label: 'Paid out', type: 'money' },
    { key: 'margin',  label: 'Margin',   type: 'money', signed: true },   // hidden if not in capabilities
  ],
  filters: ['period', 'granularity', 'country', 'status', 'hideUnprofitable'],
  charts: ['trend', 'share'],
};
```
```vue
<!-- src/reports/sales-by-account/Page.vue -->
<template><ReportPage :config="config" :store="store" /></template>
<script setup>
import ReportPage from '@/components/report/ReportPage.vue';
import { useSalesByAccountStore } from '@/stores/salesByAccount';
import config from './config';
const store = useSalesByAccountStore();
</script>
```

## 2. From raw-field DTO to a named report

```js
// BEFORE (old style: a filters DTO that names raw fields)
dto.columns = [dateColumn, 'accountName', 'payoutAmount', 'grossAmount', 'margin'];
dto.addFilter('margin', '>', 0);
post('reports.sales', dto.toArray());

// AFTER (api/reports.js)
export const runReport = (reportId, params) =>
  http.post(`/api/v1/reports/${reportId}/run`, params).then(r => r.data);
// params = { from, to, granularity, side, hideUnprofitable, accountIds, sort }
```
The server decides which columns exist, how totals are weighted and what "Other" is.

## 3. URL codec (one place)

```js
// src/lib/urlCodec.js
export const toQuery = (f) => ({
  from: f.from, to: f.to, g: f.granularity, side: f.side,
  c: f.accountIds.join(',') || undefined,
  hide: f.hideUnprofitable ? '1' : undefined,
});
export const fromQuery = (q) => ({
  from: q.from, to: q.to, granularity: q.g ?? 'month', side: q.side ?? 'merchant',
  accountIds: q.c ? q.c.split(',').map(Number) : [],
  hideUnprofitable: q.hide === '1',
});
// unit test: fromQuery(toQuery(x)) deep-equals x for representative x
```

## 4. Capabilities hide, never protect

```js
// src/access/store.js
export const useAccessStore = defineStore('access', {
  state: () => ({ actor: null, reports: [], columns: {}, devSwitcher: false, status: 'idle' }),
  getters: {
    canRun: (s) => (id) => s.reports.includes(id),
    hasColumn: (s) => (id, key) => (s.columns[id] ?? []).includes(key),
  },
  actions: { async load() { Object.assign(this, await api.getMe(), { status: 'ready' }); } },
});
```
```vue
<!-- ReportTable: fields are filtered by capability -> convenience only -->
fields = config.columns.filter(c => access.hasColumn(config.id, c.key))
```
If margin were present in a merchant response despite this, the bug is in the backend AccessPolicy.

## 5. Actor switcher as shell

```vue
<!-- src/app/ActorSwitcher.vue (only rendered when access.devSwitcher) -->
<script setup>
async function choose({ role, accountId }) {
  await api.setActor({ role, accountId });   // contract-defined (header or endpoint)
  await access.load();                           // new capabilities
  await router.go(0) /* or store.load() of the current report */;
}
</script>
```
Replacing it with sign-in: delete this component, add `SignInPage` in `app/`; stores and
reports are untouched.

## 6. Test setup (spike, VTU 1 + Vitest + Pinia 2)

```js
// tests/setup.js
import Vue from 'vue';
Vue.config.productionTip = false;
```
```js
// src/stores/salesByAccount.spec.js
import { setActivePinia, createPinia } from 'pinia';
import { vi } from 'vitest';
import * as api from '@/api/reports';
import { useSalesByAccountStore } from './salesByAccount';

vi.mock('@/api/reports');
beforeEach(() => setActivePinia(createPinia()));

it('ignores a stale response', async () => {
  let resolveFirst;
  api.runReport
    .mockImplementationOnce(() => new Promise(r => { resolveFirst = r; }))
    .mockResolvedValueOnce({ rows: [{ id: 2 }], totals: {} });
  const s = useSalesByAccountStore();
  const first = s.load();
  await s.load();
  resolveFirst({ rows: [{ id: 1 }], totals: {} });
  await first;
  expect(s.rows).toEqual([{ id: 2 }]);
});
```
```js
// component with VTU 1
import { createLocalVue, mount } from '@vue/test-utils';
import { PiniaVuePlugin } from 'pinia';
import { createTestingPinia } from '@pinia/testing';
const localVue = createLocalVue(); localVue.use(PiniaVuePlugin);
const wrapper = mount(Page, { localVue, pinia: createTestingPinia({ stubActions: false }) });
```

## 7. CI grep sensor

```sh
# fails if forbidden shapes appear under src
! grep -rnE "addFilter\(|hasPermission\(|\\\$eventBus|from 'axios'" src --include='*.vue' --include='*.js' \
  | grep -v "src/api/"
```

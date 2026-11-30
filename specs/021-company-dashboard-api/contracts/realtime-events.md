# Supabase Realtime Event Mapping: Company-Wide Inventory & POS Dashboard

**Feature**: `021-company-dashboard-api`  
**Transport**: Supabase Realtime **Broadcast** channels (No Redis; no un-scoped `postgres_changes` across open-RLS tables)

---

## 1. Channel Topology & Authorization Rules

1. **Channel Naming**:
   - `dashboard:company:{companyId}` — company-wide events (e.g., product catalog changes).
   - `dashboard:company:{companyId}:branch:{branchId}` — branch-scoped events (POS register sessions, shifts, branch POs, branch notifications).
   - `dashboard:company:{companyId}:warehouse:{warehouseId}` — warehouse-scoped events (stock balances, reservations, receiving, stock counts, transfers).
   - `dashboard:company:{companyId}:user:{employeeId}` — personal employee notifications (`recipient_employee_id = employeeId`).
2. **Subscription Authorization**:
   - Frontend `useDashboardRealtime(activeTab, authMeta)` subscribes **ONLY** to channels permitted by the user's `DashboardAuthorizationMetadata.scope` AND relevant to the currently visible `activeTab`.
   - When the user is branch- or warehouse-restricted, the client subscribes only to its authorized branch/warehouse channels—never the company-wide broadcast channel for branch/warehouse data.
3. **Zero Sensitive Payloads**:
   - Broadcast events transmit **invalidation signals only**:
     ```ts
     export interface DashboardRealtimeInvalidationEvent {
       domain:
         | 'products'
         | 'inventory'
         | 'purchasing'
         | 'receiving'
         | 'pos'
         | 'shifts'
         | 'cash'
         | 'stock_count'
         | 'transfers'
         | 'notifications'
       eventType: string
       branchId?: string | null
       warehouseId?: string | null
       entityId?: string | null
       occurredAt: string
     }
     ```
   - Zero prices, unit costs, cash amounts, customer names, or employee details are included in Broadcast messages. Authoritative data is always refetched over HTTPS from authorized `/api/dashboard/*` endpoints.

---

## 2. Event-to-Query Invalidation Matrix (All 12 Categories)

| # | Module | Operational Event (`eventType`) | Channel Scope | Visible Tabs Listening | Targeted React Query Key Prefixes Invalidated |
|---|---|---|---|---|---|
| 1 | Products | `product.created`, `product.updated`, `product.approved` | `company:{companyId}` | `overview`, `products` | `['dashboard','products']`, `['dashboard','overview','kpis']`, `['dashboard','overview','summary']` |
| 2 | Inventory | `inventory.balance_changed` | `warehouse:{warehouseId}` (+ `company` for unrestricted) | `overview`, `inventory` | `['dashboard','inventory','balances']`, `['dashboard','inventory','low-stock']`, `['dashboard','inventory','out-of-stock']`, `['dashboard','inventory','summary']`, `['dashboard','overview']` |
| 3 | Inventory | `inventory.reservation_changed` | `warehouse:{warehouseId}` | `overview`, `inventory` | `['dashboard','inventory','reserved']`, `['dashboard','inventory','balances']`, `['dashboard','inventory','summary']`, `['dashboard','overview','kpis']` |
| 4 | Purchasing | `purchasing.order_created`, `purchasing.order_approved` | `branch:{branchId}`, `warehouse:{warehouseId}` | `overview`, `purchasing`, `inventory` | `['dashboard','purchasing']`, `['dashboard','inventory','incoming']`, `['dashboard','overview','kpis']`, `['dashboard','overview','attention']` |
| 5 | Receiving | `receiving.receipt_posted` | `branch:{branchId}`, `warehouse:{warehouseId}` | `overview`, `receiving`, `purchasing`, `inventory` | `['dashboard','receiving']`, `['dashboard','purchasing']`, `['dashboard','inventory','balances']`, `['dashboard','inventory','incoming']`, `['dashboard','overview']` |
| 6 | POS | `pos.register_session_opened`, `pos.register_session_closed` | `branch:{branchId}` | `overview`, `pos` | `['dashboard','pos']`, `['dashboard','overview','kpis']`, `['dashboard','overview','attention']` |
| 7 | Shifts | `shifts.shift_started`, `shifts.shift_ended` | `branch:{branchId}` | `overview`, `shifts`, `pos` | `['dashboard','shifts']`, `['dashboard','pos','terminals']`, `['dashboard','overview','kpis']` |
| 8 | Cash | `cash.variance_submitted` | `branch:{branchId}` | `overview`, `pos`, `shifts` | `['dashboard','pos','cash-variances']`, `['dashboard','pos','awaiting-close']`, `['dashboard','shifts','reconciliation']`, `['dashboard','overview','attention']` |
| 9 | Stock Count | `stock_count.started`, `stock_count.completed` | `warehouse:{warehouseId}` | `overview`, `stock-count` | `['dashboard','stock-count']`, `['dashboard','overview','kpis']`, `['dashboard','overview','attention']` |
| 10 | Stock Count | `stock_count.variance_approved`, `stock_count.posted` | `warehouse:{warehouseId}` | `overview`, `stock-count`, `inventory` | `['dashboard','stock-count']`, `['dashboard','inventory','balances']`, `['dashboard','inventory','summary']`, `['dashboard','overview']` |
| 11 | Transfers | `transfers.dispatched`, `transfers.received` | `warehouse:{sourceWarehouseId}`, `warehouse:{destWarehouseId}` | `overview`, `transfers`, `inventory` | `['dashboard','transfers']`, `['dashboard','inventory','balances']`, `['dashboard','overview','attention']` |
| 12 | Notifications | `notifications.created` | `user:{employeeId}` or `branch:{branchId}` | All active tabs (Notification badge) + `notifications` | `['dashboard','notifications']` |

---

## 3. Client Subscription Lifecycle & Resilience Rules

1. **Tab-Scoped Subscriptions**: Switching tabs unsubscribes from channels not needed by the newly active tab (keeping only lightweight `notifications` badge subscription + active tab domain channels).
2. **Debouncing (500ms per query key family)**: Rapid event bursts (e.g., POS checkout completing 10 lines + cash movement + shift counter update) coalesce into a single `queryClient.invalidateQueries` call per query key family.
3. **Deduplication**: Singleton channel registry keyed by channel topic prevents duplicate subscriptions during React 19 StrictMode double-mounts or tab re-renders.
4. **Cleanup & Session Expiry**:
   - Component unmount or logout calls `supabase.removeChannel(channel)` immediately.
   - Listening to `supabase.auth.onAuthStateChange`: on `SIGNED_OUT` or expired token refresh failure, immediately tear down all active channels and prevent reconnect attempts until re-authenticated.
5. **Reconnection**: On `CHANNEL_ERROR` or `TIMED_OUT`, apply exponential backoff (1s → 2s → 5s → max 30s) and perform one targeted active-tab query invalidation upon `SUBSCRIBED` recovery to close missed-event gaps.

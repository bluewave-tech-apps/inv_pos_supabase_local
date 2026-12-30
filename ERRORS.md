# Project Error & Learning Log

## [2026-11-02 02:04] - Dotenv Runtime Failure in Browser Client (Undefined reduce)

- **Type**: Integration
- **Severity**: High
- **File**: `src/lib/db/prisma.ts:1` & `src/modules/rbac/services/authorization.server.ts:169`
- **Agent**: @debugger
- **Root Cause**: `import 'dotenv/config'` was placed in `src/lib/db/prisma.ts`. `prisma` was subsequently retained in client bundles because `authorization.server.ts` mixed a `createServerFn` with a regular server function (`authorizeOperation`) imported by server modules, preventing dead-code elimination. In the browser, `dotenv` executed and attempted to parse `process.argv` (which is `undefined`), throwing `TypeError: Cannot read properties of undefined (reading 'reduce')`.
- **Error Message**:
  ```
  dotenv_config.js?v=24792287:412 Uncaught TypeError: Cannot read properties of undefined (reading 'reduce')
      at optionMatcher (dotenv_config.js?v=24792287:412:28)
      at dotenv_config.js?v=24792287:433:28
      at dotenv_config.js?v=24792287:436:3
  ```
- **Fix Applied**:
  1. Removed `import 'dotenv/config'` from [src/lib/db/prisma.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/db/prisma.ts) (Vite natively manages environment variables across client and SSR).
  2. Isolated `authorizeOperation` into a standalone server module [src/modules/rbac/services/operation-authorizer.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/services/operation-authorizer.server.ts) so [src/modules/rbac/services/authorization.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/services/authorization.server.ts) exclusively exports `createServerFn`, enabling TanStack Start to strip all server/database code cleanly from client builds.
  3. Re-pointed imports in `inventory.server.ts` and `warehouse.server.ts` to `operation-authorizer.server.ts`.
- **Prevention**: Never import `dotenv` or Node.js runtime globals in source modules. Never mix regular server functions with `createServerFn` in the same module if that module is imported by client components or route guards.
- **Status**: Fixed

---

## [2026-11-03 12:48] - First-Login Password Change Unauthorized Session & SSR Cookie Desynchronization

- **Type**: Integration
- **Severity**: High
- **File**: `src/modules/employees/components/FirstLoginPasswordDialog.tsx:99` & `src/modules/auth/api/auth.server.ts:348`
- **Agent**: @debugger & @backend-specialist
- **Root Cause**: `createServerSupabaseClient()` instantiated a bare anonymous Supabase client with `{ persistSession: false, autoRefreshToken: false }` and without request context or cookies. Meanwhile, the browser Supabase client stored sessions in `localStorage` rather than HTTP cookies. When `FirstLoginPasswordDialog` called `completeFirstLoginPasswordChangeServerFn`, the server function called `supabase.auth.getUser()`, which always returned `null` user, triggering an "Unauthorized session" error. Additionally, upon browser reload, `getCurrentSessionServerFn` failed for the same reason.
- **Error Message**:
  ```
  Unauthorized session
  ```
- **Fix Applied**:
  1. Migrated [src/lib/supabase/client.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/supabase/client.ts) from `createClient` to `createBrowserClient` from `@supabase/ssr` to synchronize auth tokens automatically to `document.cookie`.
  2. Upgraded [src/lib/supabase/server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/supabase/server.ts) `createServerSupabaseClient` to read cookies from TanStack Start's `getRequest()`, parse `Authorization: Bearer <token>`, and accept explicit token parameters.
  3. Updated [src/modules/auth/api/auth.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/auth/api/auth.server.ts) (`completeFirstLoginPasswordChangeServerFn` and `getCurrentSessionServerFn`) to accept an optional `accessToken` with dual resolution (token first, cookie second).
  4. Implemented dual-defense password update in [src/modules/employees/components/FirstLoginPasswordDialog.tsx](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/employees/components/FirstLoginPasswordDialog.tsx): updates password via client Supabase first, retrieves fresh token, and invokes server function with token to complete database update and security logging.
  5. Added comprehensive unit tests in [src/test/auth-rbac/first-login-session.test.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/test/auth-rbac/first-login-session.test.ts).
- **Prevention**: In full-stack frameworks (TanStack Start / Next.js), never rely on client-side `localStorage` alone for server functions. Always use `@supabase/ssr` cookie synchronization coupled with direct JWT parameter fallback for critical security operations.
- **Status**: Fixed

---

## [2026-11-09 18:14] - Client Bundle Prisma Leak via Zustand Stores & TanStack Router Route Exports

- **Type**: Runtime & Process
- **Severity**: Critical
- **File**: `src/modules/purchasing/stores/purchase-order.store.ts:9`, `src/modules/purchasing/stores/purchase-receive.store.ts:9`, `src/routes/purchasing/**/*.tsx`
- **Agent**: @debugger & @frontend-developer
- **Root Cause**:
  1. Zustand stores (`purchase-order.store.ts` and `purchase-receive.store.ts`) imported backend services (`PurchaseOrderService` and `PurchaseReceiveService`) solely to use static calculation methods (`calculateLineFinancials`, `calculateOrderTotals`, `calculateBaseQuantity`). Importing these services dragged `@/lib/db/prisma`, `@prisma/client`, and Node built-in dependencies (`node:url`, `node:path`, `node:crypto`) directly into the browser client bundle, crashing at runtime with `__banner_node_url.fileURLToPath is not a function`.
  2. Route components in `src/routes/purchasing/**/*.tsx` had `export function PageName()` alongside `export const Route = createFileRoute(...)`, causing TanStack Router to issue code-splitting warnings because extra exported components are not code-split.
- **Error Message**:
  ```
  Module "node:url" has been externalized for browser compatibility. Cannot access "node:url.fileURLToPath" in client code.
  @prisma_client_runtime_client.js?v=a5fe12ab:2569 Uncaught TypeError: __banner_node_url.fileURLToPath is not a function
      at @prisma_client_runtime_client.js?v=a5fe12ab:2569:36

  [tanstack-router] These exports from ".../src/routes/purchasing/dashboard.tsx" will not be code-split and will increase your bundle size:
  - PurchasingDashboardPage
  ```
- **Fix Applied**:
  1. Extracted client-safe calculation logic into a standalone utility file [src/modules/purchasing/utils/purchasing-calculations.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/purchasing/utils/purchasing-calculations.ts).
  2. Refactored [src/modules/purchasing/stores/purchase-order.store.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/purchasing/stores/purchase-order.store.ts) and [src/modules/purchasing/stores/purchase-receive.store.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/purchasing/stores/purchase-receive.store.ts) to import exclusively from `purchasing-calculations.ts`.
  3. Delegated calculations in [src/modules/purchasing/services/purchase-order.service.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/purchasing/services/purchase-order.service.ts) and [src/modules/purchasing/services/purchase-receive.service.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/purchasing/services/purchase-receive.service.ts) to `purchasing-calculations.ts`.
  4. Switched top-level service instantiations in purchasing `.api.ts` server functions to lazy getter instantiation (`getPoService`, etc.), ensuring zero top-level instantiation in client stubs.
  5. Converted static Prisma imports in [src/routes/api/events.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/routes/api/events.ts) to dynamic `await import()` inside server handlers to protect browser route definitions.
  6. Removed `export` from page component functions across all route files under `src/routes/purchasing/`, ensuring only `Route` is exported.
- **Prevention**: Client-side stores and components must never import server-side service classes. Pure math/calculation functions should live in client-safe utility files (`utils/*.ts`). Route files in TanStack Router must only export `Route`.
- **Status**: Fixed

---

## [2026-11-16 17:25] - SSR 500 Error (`createServerFn(...).inputValidator is not a function`) Triggering Browser JSON Extension Crash

- **Type**: Integration & Runtime
- **Severity**: Critical
- **File**: `src/modules/notifications/api/notifications.server.ts:6` (and 14 additional `.api.ts` server-function modules)
- **Agent**: @debugger
- **Root Cause**: `@tanstack/react-start@1.169.4` (`@tanstack/start-client-core@1.170.39`) exposes `.validator(...)` on `createServerFn(...)`, not `.inputValidator(...)`. Because `src/routes/__root.tsx` imports `AppLayout` -> `AppNavbar` -> `NotificationBell` -> `useNotifications` -> `notifications.server.ts`, calling `.inputValidator(...)` at module top-level threw `TypeError: createServerFn(...).inputValidator is not a function` during SSR module evaluation. Every request (including `/` and `/favicon.ico`) failed with HTTP 500 `application/json` (`{"status":500,"statusText":"","unhandled":true,"message":"HTTPError"}`), which in turn caused the browser's Awesome JSON Viewer Pro extension to intercept the JSON error payload and throw `SyntaxError: Unexpected token 'T', "Tree\nChart"... is not valid JSON`.
- **Error Message**:
  ```
  TypeError: (0 , __vite_ssr_import_1__.createServerFn)(...).inputValidator is not a function
      at eval (src/modules/notifications/api/notifications.server.ts:6:4)
  ```
- **Fix Applied**: Replaced `.inputValidator(` with `.validator(` across [src/modules/notifications/api/notifications.server.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/notifications/api/notifications.server.ts) and all 14 other affected server-function modules (`documents.api.ts`, `payments.api.ts`, `product-exchanges.api.ts`, `reconciliation.api.ts`, `transactions.api.ts`, `transfer-posting.api.ts`, `transfer-dispatches.api.ts`, `transfer-exceptions.api.ts`, `transfer-pickings.api.ts`, `transfer-receipts.api.ts`, `transfer-reports.api.ts`, `transfer-requests.api.ts`, `transfer-reservations.api.ts`, `transfer-settings.api.ts`).
- **Prevention**: Always use `.validator(...)` with the installed `@tanstack/react-start` version (`1.169.4`) and run `pnpm run typecheck` before merging server-function modules.
- **Status**: Fixed

---

## [2026-11-18 20:00] - Supabase Studio GraphiQL 500 Statement Timeout & Manifest 401 Unauthorized

- **Type**: Infrastructure & Integration
- **Severity**: High
- **File**: `inventory/volumes/db/roles.sql:10` & `inventory/volumes/api/kong.yml:455`
- **Agent**: @software-engineer
- **Root Cause**:
  1. The self-hosted PostgreSQL database contains 255 tables and complex foreign key graphs in the `public` schema. When Supabase Studio's GraphiQL interface loads at `/project/default/integrations/graphiql/graphiql`, it issues a comprehensive GraphQL schema introspection query (`/api/platform/projects/default/api/graphql` -> Kong `/graphql/v1` -> PostgREST `/rpc/graphql`). Compiling this AST in `pg_graphql` requires ~3.8–4.7 seconds. However, PostgreSQL's `anon` role was configured with the default `statement_timeout = 3s`. PostgreSQL aborted the query with code `57014: canceling statement due to statement timeout`, PostgREST raised HTTP 500, and Studio reported `Failed to load resource: the server responded with a status of 500 (Internal Server Error)`.
  2. In `inventory/volumes/api/kong.yml`, all routes under `/` were intercepted by the `dashboard` catch-all service protected with HTTP Basic Authentication (`basic-auth`). Modern browsers fetch `<link rel="manifest" href="/favicon/manifest.json">` as an unauthenticated subresource by default, resulting in `Failed to load resource: the server responded with a status of 401 (Unauthorized)`.
- **Error Message**:
  ```
  manifest.json:1  Failed to load resource: the server responded with a status of 401 (Unauthorized)
  graphiql:1 Manifest fetch from http://localhost:8001/favicon/manifest.json failed, code 401
  :8001/api/platform/projects/default/api/graphql:1  Failed to load resource: the server responded with a status of 500 (Internal Server Error)
  ```
- **Fix Applied**:
  1. Updated [inventory/volumes/db/roles.sql](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/inventory/volumes/db/roles.sql) to set `statement_timeout = '30s'` for roles `anon`, `authenticated`, and `authenticator`. Applied these settings directly to the live `supabase-inventory-db` database catalog, updated `graphql_public.graphql` with a 30s statement timeout, and executed `NOTIFY pgrst, 'reload config';`.
  2. Added an unauthenticated route `studio-favicon` for `/favicon` in [inventory/volumes/api/kong.yml](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/inventory/volumes/api/kong.yml) before the protected `dashboard` service, and restarted `supabase-inventory-kong`.
  3. Validated with automated test scripts that the full introspection query succeeds with HTTP 200 in ~4.7s returning 6.3 MB, and `/favicon/manifest.json` returns HTTP 200 without authentication.
- **Prevention**: In applications with large database schemas (100+ tables), default 3-second statement timeouts for PostgREST anon roles must be scaled appropriately to accommodate introspection and nested queries. Static subresources (favicons, manifests) should always have dedicated unauthenticated bypass routes in API gateways.
- **Status**: Fixed

---

## [2026-11-28 00:42] - Prisma `employee.findFirst()` `ECONNREFUSED` on Port `6433` in `auth.server.ts`

- **Type**: Configuration & Runtime
- **Severity**: Critical
- **File**: `.env:9`, `src/modules/auth/api/auth.server.ts:54`, `src/lib/db/prisma.ts:52`
- **Agent**: @software-engineer
- **Root Cause**:
  1. `.env` configured `DATABASE_URL` with port `6433` (`localhost:6433`), where no database or pooler service was listening (`ECONNREFUSED`). The local Supabase Docker stack exposes `supabase-inventory-db` directly on `localhost:5433` and `supabase-inventory-pooler` (Supavisor) on `localhost:6544` / `5443`.
  2. `auth.server.ts` constructed `{ OR: [{ authUserId }, { email }] }` inline across three server functions without guarding against undefined/blank emails, and `loginServerFn` allowed raw Prisma errors to propagate unhandled to the client.
- **Error Message**:
  ```
  PrismaClientKnownRequestError:
  Invalid `prisma.employee.findFirst()` invocation in
  src/modules/auth/api/auth.server.ts:54:44
  code: 'ECONNREFUSED'
  ```
- **Fix Applied**:
  1. Updated [.env](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/.env) and [.env.example](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/.env.example) `DATABASE_URL` to use `localhost:5433/inventory`.
  2. Attached a `pool.on('error', ...)` listener once on `pg.Pool` creation in [src/lib/db/prisma.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/db/prisma.ts).
  3. Extracted `buildEmployeeLookupWhere` into [src/modules/auth/utils/employee-lookup.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/auth/utils/employee-lookup.ts) (keeping `auth.server.ts` strictly `createServerFn`-only), applied it to all three employee lookups, and wrapped `loginServerFn`'s employee lookup/linking flow in a safe `try/catch`.
  4. Added unit and live connectivity tests in [src/test/auth-rbac/auth-employee-lookup.test.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/test/auth-rbac/auth-employee-lookup.test.ts).
- **Prevention**: Keep `.env` and `.env.example` ports synchronized with `inventory/.env` (`POSTGRES_HOST_PORT=5433`), avoid unguarded `OR` clauses with optional fields in Prisma queries, and catch database errors in `createServerFn` auth boundaries.
- **Status**: Fixed

---

## [2026-12-01 22:45] - `RefundDetailsPage` Rules of Hooks Crash & Realtime WebSocket HTTP `431` via Kong `Cookie` Forwarding

- **Type**: Runtime & Infrastructure
- **Severity**: Critical
- **File**: `src/modules/refunds/components/pages/RefundDetailsPage.tsx:85`, `inventory/volumes/api/kong.yml:231`, `src/modules/rbac/services/realtime-invalidation.ts:24`, `src/router.tsx:38`, `src/routes/__root.tsx:78`
- **Agent**: @software-engineer
- **Root Cause**:
  1. **Rules of Hooks violation**: `RefundDetailsPage.tsx` invoked `useReverseCompletedRefund`, `useExecuteExchangeRefund`, and five `useState` hooks *after* the `if (isLoading)` and `if (error || !refund)` early returns. When `useRefundDetail` transitioned from loading (57 hooks) to loaded (58+ hooks), React threw `Error: Rendered more hooks than during the previous render`.
  2. **Realtime WebSocket HTTP `431`**: Browser requests to `ws://localhost:8001/realtime/v1/websocket?apikey=...` failed with `HTTP 431 Request Header Fields Too Large` in Kong/Realtime because Chrome attaches all shared `localhost` cookies (exceeding Phoenix/Bandit's ~6 KB header threshold) to `ws://localhost:8001`, and Kong forwarded the `Cookie` header verbatim to `realtime-dev.supabase-realtime:4000` even though Supabase Realtime authenticates via `apikey`/`x-api-key` and WebSocket tokens. Additionally, `useSecurityRealtimeListener` subscribed before `profile?.employeeId` resolved.
  3. **Missing Route Error Fallback**: Neither `src/router.tsx` nor `src/routes/__root.tsx` configured `defaultErrorComponent` / `errorComponent`.
- **Error Message**:
  ```text
  WebSocket connection to 'ws://localhost:8001/realtime/v1/websocket?apikey=...' failed
  [Realtime] Security channel notice: CHANNEL_ERROR channel error: transport failure
  Error: Rendered more hooks than during the previous render. at useReverseCompletedRefund (useRefunds.ts:318:10) at RefundDetailsPage (RefundDetailsPage.tsx:101:27)
  Warning: The following error wasn't caught by any route! At the very least, consider setting an 'errorComponent' in your RootRoute!
  ```
- **Fix Applied**:
  1. Hoisted `useReverseCompletedRefund`, `useExecuteExchangeRefund`, and all five exchange `useState` calls above the early returns in [RefundDetailsPage.tsx](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/refunds/components/pages/RefundDetailsPage.tsx), deriving `const activeRefundId = refund?.id ?? refundId`.
  2. Stripped the `Cookie` header via `request-transformer` (`remove.headers: [Cookie]`) on `realtime-v1-ws` and `realtime-v1-rest` in [kong.yml](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/inventory/volumes/api/kong.yml) and restarted `supabase-inventory-kong`.
  3. Guarded `useSecurityRealtimeListener()` in [realtime-invalidation.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/modules/rbac/services/realtime-invalidation.ts) until `currentEmployeeId` is resolved.
  4. Added bilingual [RouteErrorPage.tsx](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/components/common/RouteErrorPage.tsx), registered `defaultErrorComponent` in [router.tsx](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/router.tsx), and added a non-exported `RootErrorComponent` to [__root.tsx](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/routes/__root.tsx).
- **Prevention**: Never place React hooks after conditional returns; strip unused browser `Cookie` headers on WebSocket/Realtime Kong routes; configure `defaultErrorComponent` and root `errorComponent` in TanStack Router.
- **Status**: Fixed

---

## [2026-12-07 10:47] - First-Login Password Change Server Error (Missing `SUPABASE_SERVICE_ROLE_KEY` in `.env`)

- **Type**: Configuration & Security
- **Severity**: High
- **File**: `.env`, `src/lib/supabase/config.ts`, `src/lib/supabase/admin.ts`, `vite.config.ts`, `src/modules/auth/api/auth.server.ts:564`
- **Agent**: @software-engineer
- **Root Cause**:
  1. In commit `6ee67f5`, `FirstLoginPasswordDialog` moved password updates from the client Supabase session to `completeFirstLoginPasswordChangeServerFn` -> `getSupabaseAdmin().auth.admin.updateUserById(...)`.
  2. Local `.env` stored the Supabase secret key under `VITE_SUPABASE_SECRET_KEY` instead of `SUPABASE_SERVICE_ROLE_KEY` (as documented in `.env.example` and `.env.production`).
  3. `src/lib/supabase/config.ts` captured `SUPABASE_SERVICE_ROLE_KEY` once at module load time, preventing Vite's `refreshDotenvOnRestartPlugin` from hot-reloading changes, and `getSupabaseAdmin()` threw an untyped `Error` that `formatSanitizedDatabaseError(err)` reduced to `{ name: 'Error', code: 'UNKNOWN' }`, leaving only the generic `"Unable to complete password update due to a server error. Please try again."` response.
- **Error Message**:
  ```json
  {
    "success": false,
    "message": "Unable to complete password update due to a server error. Please try again."
  }
  ```
- **Fix Applied**:
  1. Renamed `VITE_SUPABASE_SECRET_KEY` to `SUPABASE_SERVICE_ROLE_KEY` in local `.env` (removing the unsafe `VITE_` client exposure prefix).
  2. Added dynamic getters (`getSupabaseUrl`, `getSupabaseAnonKey`, `getSupabaseServiceRoleKey`) in [config.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/supabase/config.ts) and updated [admin.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/supabase/admin.ts) to read them dynamically with URL/key-fingerprinted singleton caching and a typed `SupabaseAdminConfigError` (`code: 'SUPABASE_ADMIN_NOT_CONFIGURED'`).
  3. Added `checkSupabaseAdminKeyEnv()` startup/watch warnings and `'**/lib/supabase/admin*'` client `importProtection` in [vite.config.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/vite.config.ts).
  4. Added unit tests in [supabase-admin.test.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/test/auth-rbac/supabase-admin.test.ts) and [auth-session.server.test.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/test/auth-rbac/auth-session.server.test.ts).
- **Prevention**: Never prefix Supabase service secrets with `VITE_`; validate `SUPABASE_SERVICE_ROLE_KEY` on dev startup; use typed configuration errors with explicit `code` properties when errors pass through `formatSanitizedDatabaseError`.
- **Status**: Fixed

---

## [2026-12-10 08:05] - Multi-Tenant Raw SQL Foreign Key Violation (`stock_balances_company_id_fkey` / Code `23503`)

- **Type**: Multi-Tenancy & Database Isolation
- **Severity**: Critical
- **File**: `src/lib/db/prisma.ts:189`, `src/modules/stock-balance/services/stock-posting-engine.service.ts:156` (and 44 additional raw SQL modules/repositories)
- **Agent**: @software-engineer
- **Root Cause**:
  1. **Hardcoded `public.` table prefixes in raw SQL**: In `StockPostingEngine.postTransaction`, `tx.inventoryTransaction.create(...)` used Prisma's model query builder (which honored `PrismaPg({ schema })` and targeted the active dedicated tenant schema where `companies.id = 1` exists). Immediately afterward, `tx.$executeRaw` executed `INSERT INTO public.stock_balances (...)`, bypassing the tenant schema and targeting `public.stock_balances` (where `public.companies` did not contain `id = 1`), triggering PostgreSQL error `23503` on `stock_balances_company_id_fkey`. The same hardcoded `public.<table_name>` pattern existed across 45 service and repository files (~498 occurrences).
  2. **`@prisma/adapter-pg` does not configure PostgreSQL `search_path`**: `new PrismaPg(pgPool, { schema })` only passes `schemaName` to Prisma's query engine for generated model SQL; it never sets `search_path` on `pgPool` connections. Without transaction-local `search_path`, unqualified tables and schema-local enum casts (e.g., `::"StockStatus"`) in raw SQL would still resolve to `public` instead of the active `tenant_*` schema.
- **Error Message**:
  ```text
  prisma:error
  Invalid `prisma.$executeRaw()` invocation:

  Raw query failed. Code: `23503`. Message: `insert or update on table "stock_balances" violates foreign key constraint "stock_balances_company_id_fkey"`
  ```
- **Fix Applied**:
  1. Added `TenantScopedPrismaPg` in [prisma.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/lib/db/prisma.ts) for all non-`public` tenant schemas, executing `SET LOCAL search_path TO "<tenant_schema>", public, extensions` at the start of every transaction and wrapping standalone `$queryRaw` / `$executeRaw` calls in a transaction-local `BEGIN / SET LOCAL / COMMIT` (or `ROLLBACK` on error) so `search_path` never leaks across the shared `pgPool`.
  2. Removed hardcoded `public.` table prefixes from raw SQL across all 45 production modules/repositories in `src/modules/` (stock balance, inventory, customers, documents, fulfillment, POS, products, refunds, returns, sales, sales channels, transfers, and dashboard repositories).
  3. Added transactional raw SQL, standalone raw SQL, shared pool `search_path` hygiene, and static `public.<table_name>` regression guard tests in [tenant-security-isolation.test.ts](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/src/test/tenant-context/tenant-security-isolation.test.ts).
- **Prevention**: Never qualify tenant operational tables with `public.` in raw SQL (`$queryRaw` / `$executeRaw`); always let the schema-scoped adapter's transaction-local `search_path` resolve operational tables and schema-local enum types. Enforced automatically by the static regression test in `tenant-security-isolation.test.ts`.
- **Status**: Fixed

---

## [2026-12-14 21:22] - `pnpm run dev` Blocked Before Port `3055` (`@prisma/config` `TypeError: Cannot read properties of undefined (reading 'right')`)

- **Type**: Dependency Resolution & Tooling
- **Severity**: Critical
- **File**: `package.json:123`, `pnpm-lock.yaml`
- **Agent**: `@software-engineer`
- **Root Cause**: Commit `1c6f2c0` added unbounded `>=` ranges in `pnpm.overrides` (`"effect": ">=3.22.1"`, etc.). pnpm resolved `@prisma/config@7.10.1`'s `effect` dependency across a breaking major version to `effect@4.2.1`, where `Either` was removed. Running `pnpm run dev` triggered `predev` (`prisma generate`), which crashed in `@prisma/config/dist/index.js:254` (`import_effect.Either.right(config)`) before Vite could bind to port `3055`. The same unbounded `>=` ranges also pushed `cross-spawn` (`8.0.0`), `glob` (`15.0.5`), and `uuid` (`14.0.3`) across major versions.
- **Error Message**:
  ```text
  Failed to load config file "E:\web-projects\web-mobile-work-apps\inventory_marketplace\inv_pos_supabase_local" as a TypeScript/JavaScript module. Error: TypeError: Cannot read properties of undefined (reading 'right')
  ```
- **Fix Applied**: Replaced all 8 unbounded `>=` overrides in [package.json](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/package.json) with caret (`^`) major-bounded ranges (`^3.22.1`, `^7.1.1`, `^14.0.6`, `^11.1.1`, `^11.0.8`, `^5.51.3`, `^2.1.2`, `^0.12.5`) and regenerated [pnpm-lock.yaml](file:///e:/web-projects/web-mobile-work-apps/inventory_marketplace/inv_pos_supabase_local/pnpm-lock.yaml) via `pnpm install`.
- **Prevention**: Always use major-bounded version ranges (`^x.y.z` or `>=x.y.z <nextMajor.0.0`) in `pnpm.overrides`; never use unbounded `>=` overrides that can silently cross breaking major versions.
- **Status**: Fixed

---

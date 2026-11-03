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


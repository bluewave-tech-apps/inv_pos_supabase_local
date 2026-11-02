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


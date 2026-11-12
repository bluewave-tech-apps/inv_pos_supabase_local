# Strategic Migration Plan: Transitioning Legacy `/inventory/suppliers` to Enterprise Supplier Module

> **Feature Area**: Navigation, Routing & Supplier Master Data Architecture  
> **Status**: Ready for Execution  
> **Target Slug**: `PLAN-supplier-module-migration.md`  
> **DNA Compliance**: Constitution v4.0, Antigravity Rules v2.0  

---

## 🟢 1. Discovery & Terrain Analysis (Current State)

### 1.1 Context & Background
In earlier development iterations (Phase 006 - Inventory Tracking), a placeholder route `src/routes/inventory/suppliers.tsx` was created with static starter mock data (`starterSuppliers = [{ id: 'sup-1', name: 'Atlas Coffee Importers Ltd'... }]`).

Subsequently, a production-grade **Enterprise Supplier Management Module (Feature 009)** was implemented:
- **Routes**: `/suppliers` (`index.tsx`), `/suppliers/new` (`new.tsx`), `/suppliers/reports` (`reports.tsx`), `/suppliers/$supplierId` (`$supplierId.tsx`).
- **Core Domain**: `src/modules/suppliers/` (API client, server functions, Zustand store, TanStack Table, validation schemas, review scorecards, document management).
- **Backend & DB**: Prisma schema models (`Supplier`, `SupplierContact`, `SupplierAddress`, `SupplierProductPricing`, etc.), Supabase RLS policies, PostgreSQL audit triggers.
- **Localization**: Rich bilingual dictionary (`src/locales/en/suppliers.json`, `src/locales/ar/suppliers.json`).

### 1.2 Discrepancies & Technical Debt
1. **Dual Navigation in Sidebar (`AppSidebar.tsx`)**:
   - `sectionInventory` still includes `{ to: "/inventory/suppliers", labelKey: "nav.suppliers", icon: Users }`.
   - `sectionSuppliers` already exists independently with `{ to: "/suppliers", labelKey: "nav.suppliers", icon: Truck }` and reports.
   - **User Impact**: Users are confused by seeing "Suppliers" in two places; clicking the one under Inventory leads to fake, non-functional mock cards.
2. **Command Palette Stale Route (`CommandSearchDialog.tsx`)**:
   - Routes command search for "Suppliers" directly to `/inventory/suppliers` instead of `/suppliers`.
   - Lacks quick commands for `/suppliers/new` (Register Supplier) and `/suppliers/reports`.
3. **App Header Title Mismatch (`AppNavbar.tsx`)**:
   - `getSectionTitle()` checks `currentPath.startsWith("/inventory/suppliers")` but contains **no match** for the new `/suppliers` paths.
   - **User Impact**: Navigating the real module leaves the navbar header title empty or incorrectly resolved.
4. **Legacy Route File (`src/routes/inventory/suppliers.tsx`)**:
   - Contains 90 lines of dead mock code that is disconnected from the real database.

---

## 🟡 2. Strategic Implementation Plan

> [!IMPORTANT]
> **Zero Breaking Changes & Bookmark Resiliency**:
> Rather than abruptly 404'ing `/inventory/suppliers`, we will turn `src/routes/inventory/suppliers.tsx` into an explicit TanStack Router redirect to `/suppliers` (HTTP 301/302 client redirect via `beforeLoad: () => { throw redirect({ to: '/suppliers', replace: true }); }`). This ensures existing user bookmarks or lingering external links transition seamlessly without disruption.

> [!WARNING]
> **Route Tree Generation**:
> After modifying or removing route files, TanStack Router regenerates `src/routeTree.gen.ts`. We must ensure `pnpm exec tsr generate` or dev server synchronization runs cleanly without type errors.

### 2.1 Target Architecture & Objectives

```mermaid
flowchart TD
    subgraph Client Navigation
        SB["AppSidebar"] -->|"Suppliers Section"| SupReal["/suppliers (Vendor Directory)"]
        Cmd["CommandSearchDialog"] -->|"Suppliers & Vendors"| SupReal
        Cmd -->|"Register Supplier"| SupNew["/suppliers/new"]
        Cmd -->|"Supplier Reports"| SupRep["/suppliers/reports"]
        Nav["AppNavbar"] -->|"Dynamic Title Resolution"| SupReal
        LegacyLink["Legacy Link / Bookmark /inventory/suppliers"] -->|"TanStack Router Redirect"| SupReal
    end

    subgraph Supplier Module
        SupReal --> ModSup["src/modules/suppliers/"]
        SupNew --> ModSup
        SupRep --> ModSup
        SupId["/suppliers/$supplierId"] --> ModSup
    end
```

### 2.2 Phase-by-Phase Breakdown

#### Phase A: Deprecate & Redirect `/inventory/suppliers`
- **File**: `src/routes/inventory/suppliers.tsx`
- **Implementation**:
  - Replace the mock component with a TanStack Router redirect:
    ```tsx
    import { createFileRoute, redirect } from '@tanstack/react-router';

    export const Route = createFileRoute('/inventory/suppliers')({
      beforeLoad: () => {
        throw redirect({
          to: '/suppliers',
          replace: true,
        });
      },
    });
    ```
  - Eliminates the starter mock data and cleanly routes any direct traffic to `/suppliers`.

#### Phase B: Clean Up Navigation (`AppSidebar.tsx`)
- **File**: `src/components/layout/AppSidebar.tsx`
- **Implementation**:
  - Remove `{ to: "/inventory/suppliers", labelKey: "nav.suppliers", icon: Users }` from `sectionInventory`.
  - Validate and retain the dedicated `sectionSuppliers`:
    - `/suppliers` with quick action to `/suppliers/new`.
    - `/suppliers/reports`.
  - Ensure correct permission guard is applied (`suppliers.supplier.view`).

#### Phase C: Synchronize Command Palette (`CommandSearchDialog.tsx`)
- **File**: `src/components/layout/CommandSearchDialog.tsx`
- **Implementation**:
  - Update the "Suppliers" command item to point to `/suppliers` and use `Truck` icon for visual consistency.
  - Add quick search entries:
    - Register Supplier (`/suppliers/new`, icon: `Plus`).
    - Supplier Reports & Performance (`/suppliers/reports`, icon: `TrendingUp` or `FileSpreadsheet`).

#### Phase D: Synchronize App Navbar Header Titles (`AppNavbar.tsx`)
- **File**: `src/components/layout/AppNavbar.tsx`
- **Implementation**:
  - Replace the stale `/inventory/suppliers` check in `getSectionTitle()` with comprehensive `/suppliers` handling:
    ```tsx
    if (currentPath.startsWith("/suppliers/new"))
      return `${t("nav.sectionSuppliers")} • ${t("suppliers.newSupplier") || "Register"}`;
    if (currentPath.startsWith("/suppliers/reports"))
      return `${t("nav.sectionSuppliers")} • ${t("nav.supplierReports") || "Reports"}`;
    if (currentPath.startsWith("/suppliers/"))
      return `${t("nav.sectionSuppliers")} • ${t("suppliers.title") || "Details"}`;
    if (currentPath.startsWith("/suppliers"))
      return t("nav.sectionSuppliers");
    ```

#### Phase E: Verify Cross-Module Deep Links
- Review purchasing PO creation (`src/routes/purchasing/orders/create.tsx`), PO details (`src/routes/purchasing/orders/$orderId.tsx`), and Goods Receipts (`src/routes/purchasing/receipts/$receiptId.tsx`).
- Ensure vendor name clicks navigate to `/suppliers/$supplierId` with active vendor parameters.

---

## 🔵 3. Surgical Task Distribution

| Task ID | Task Description | Assigned Agent | Target Files | Verification Metric |
| :--- | :--- | :--- | :--- | :--- |
| **TSK-SUP-01** | Convert `/inventory/suppliers` into TanStack Router redirect | `@frontend-specialist` | `src/routes/inventory/suppliers.tsx` | Navigating to `/inventory/suppliers` immediately redirects to `/suppliers` |
| **TSK-SUP-02** | Remove duplicate supplier entry from Inventory navigation | `@frontend-specialist` | `src/components/layout/AppSidebar.tsx` | Sidebar only renders Suppliers under dedicated `sectionSuppliers` |
| **TSK-SUP-03** | Update Command Palette search items to new supplier module | `@frontend-specialist` | `src/components/layout/CommandSearchDialog.tsx` | Searching "supplier" routes to `/suppliers`, `/suppliers/new`, `/suppliers/reports` |
| **TSK-SUP-04** | Add title resolution for `/suppliers` in top navbar | `@frontend-specialist` | `src/components/layout/AppNavbar.tsx` | Navbar displays correct breadcrumb/title across all supplier subroutes |
| **TSK-SUP-05** | Audit & update cross-links from Purchasing / Stock to Supplier Profile | `@backend-specialist` / `@frontend-specialist` | `src/routes/purchasing/` | Clicking a supplier in PO or Receipt navigates to `/suppliers/$supplierId` |
| **TSK-SUP-06** | End-to-End Build & Router Verification | `@test-engineer` | `src/routeTree.gen.ts`, Tests | `pnpm build` passes with zero errors; no broken links |

---

## 🔴 4. Plan Validation & Sign-off

### Pre-execution Checklist:
- [x] **No Code Written Yet**: Pure strategic plan.
- [x] **Zero Regressions**: Existing deep links to `/inventory/suppliers` won't 404; redirect ensures graceful backwards compatibility.
- [x] **Design System & UX Integrity**: Unifies sidebar icons (`Truck`), removes duplicate items, and aligns search palette.
- [x] **RBAC Aligned**: Adheres to `suppliers.supplier.view` permissions.

---
*Created via `/plan` workflow in compliance with Antigravity Core Constitution v4.0.*


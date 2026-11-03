# Phase 1: Data Model & Schema Specification

**Feature**: Store Management & Warehouse Assignment  
**Branch**: `005-store-warehouse-assignment`  
**Date**: 2026-11-03  
**Status**: Completed  

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    COMPANIES ||--o{ BRANCHES : "operates"
    BRANCHES ||--o{ STORES : "owns"
    BRANCHES ||--o{ WAREHOUSES : "hosts"
    CURRENCIES ||--o{ STORES : "default currency"
    ADDRESSES ||--o{ STORES : "physical location"
    EMPLOYEES ||--o{ STORES : "audits/creates"

    WAREHOUSES ||--o{ WAREHOUSE_SERVICE_BRANCHES : "authorizes"
    BRANCHES ||--o{ WAREHOUSE_SERVICE_BRANCHES : "served by"

    STORES ||--o{ STORE_WAREHOUSES : "assigns"
    WAREHOUSES ||--o{ STORE_WAREHOUSES : "fulfills for"
    EMPLOYEES ||--o{ STORE_WAREHOUSES : "approves/audits"
```

---

## 2. PostgreSQL Schema & Table Definitions

### 2.1 Evolved `stores` Table

The existing starter `stores` table is evolved in-place to support enterprise branch scoping, store types, currency associations, and operational toggles, preserving foreign key compatibility with `restaurant_tables`, `orders`, and `calendar_events`.

```sql
-- Create StoreType enum if not exists
DO $$ BEGIN
    CREATE TYPE store_type_enum AS ENUM ('RETAIL', 'ONLINE', 'WHOLESALE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Evolve public.stores
ALTER TABLE public.stores
    ADD COLUMN IF NOT EXISTS branch_id BIGINT REFERENCES public.branches(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS store_code VARCHAR(40),
    ADD COLUMN IF NOT EXISTS store_type store_type_enum NOT NULL DEFAULT 'RETAIL',
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS address_id BIGINT REFERENCES public.addresses(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS email VARCHAR(150),
    ADD COLUMN IF NOT EXISTS currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS allow_pos_sales BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS allow_online_orders BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS allow_returns BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ(6);

-- Adjust constraints on stores
ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_code_key;
ALTER TABLE public.stores ADD CONSTRAINT uq_stores_branch_code UNIQUE (branch_id, store_code);

-- Indexes for Store performance
CREATE INDEX IF NOT EXISTS idx_stores_branch_id ON public.stores(branch_id);
CREATE INDEX IF NOT EXISTS idx_stores_store_type ON public.stores(store_type);
CREATE INDEX IF NOT EXISTS idx_stores_is_active ON public.stores(is_active);
CREATE INDEX IF NOT EXISTS idx_stores_deleted_at ON public.stores(deleted_at) WHERE deleted_at IS NULL;
```

---

### 2.2 Evolved `warehouses` Table (`is_central` addition)

```sql
ALTER TABLE public.warehouses
    ADD COLUMN IF NOT EXISTS is_central BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_warehouses_is_central ON public.warehouses(is_central);
```

---

### 2.3 New `warehouse_service_branches` Table

Governs which branches a Company-level Central Warehouse or regional hub is authorized to serve.

```sql
DO $$ BEGIN
    CREATE TYPE assignment_approval_status_enum AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS public.warehouse_service_branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
    approval_status assignment_approval_status_enum NOT NULL DEFAULT 'PENDING',
    approved_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ(6),
    rejection_reason TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    updated_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_warehouse_service_branch UNIQUE (warehouse_id, branch_id)
);

CREATE INDEX IF NOT EXISTS idx_wsb_warehouse_id ON public.warehouse_service_branches(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_wsb_branch_id ON public.warehouse_service_branches(branch_id);
CREATE INDEX IF NOT EXISTS idx_wsb_approval_status ON public.warehouse_service_branches(approval_status);
```

---

### 2.4 New `store_warehouses` Junction Table

Many-to-many operational linkage between stores and warehouses with independent capabilities, priorities, and partial unique default source indexes.

```sql
CREATE TABLE IF NOT EXISTS public.store_warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
    warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    can_sell BOOLEAN NOT NULL DEFAULT true,
    can_fulfill BOOLEAN NOT NULL DEFAULT true,
    can_replenish BOOLEAN NOT NULL DEFAULT true,
    can_receive_returns BOOLEAN NOT NULL DEFAULT true,
    is_default_sales_source BOOLEAN NOT NULL DEFAULT false,
    is_default_fulfillment_source BOOLEAN NOT NULL DEFAULT false,
    is_default_replenishment_source BOOLEAN NOT NULL DEFAULT false,
    priority SMALLINT NOT NULL DEFAULT 1,
    approval_status assignment_approval_status_enum NOT NULL DEFAULT 'PENDING',
    approved_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ(6),
    rejection_reason TEXT,
    effective_from TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    effective_to TIMESTAMPTZ(6),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    updated_by_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_store_warehouse UNIQUE (store_id, warehouse_id),
    CONSTRAINT chk_store_warehouses_priority CHECK (priority > 0),
    CONSTRAINT chk_store_warehouses_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
    CONSTRAINT chk_default_sales_capability CHECK (
        is_default_sales_source = false OR (can_sell = true AND approval_status = 'APPROVED')
    ),
    CONSTRAINT chk_default_fulfillment_capability CHECK (
        is_default_fulfillment_source = false OR (can_fulfill = true AND approval_status = 'APPROVED')
    ),
    CONSTRAINT chk_default_replenishment_capability CHECK (
        is_default_replenishment_source = false OR (can_replenish = true AND approval_status = 'APPROVED')
    )
);

-- Partial unique indexes ensuring single active default per operational function per store
CREATE UNIQUE INDEX IF NOT EXISTS uq_store_default_sales_source 
    ON public.store_warehouses(store_id) 
    WHERE is_default_sales_source = true AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_default_fulfillment_source 
    ON public.store_warehouses(store_id) 
    WHERE is_default_fulfillment_source = true AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_default_replenishment_source 
    ON public.store_warehouses(store_id) 
    WHERE is_default_replenishment_source = true AND is_active = true;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_sw_store_id ON public.store_warehouses(store_id);
CREATE INDEX IF NOT EXISTS idx_sw_warehouse_id ON public.store_warehouses(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sw_priority ON public.store_warehouses(store_id, priority);
CREATE INDEX IF NOT EXISTS idx_sw_approval_status ON public.store_warehouses(approval_status);
CREATE INDEX IF NOT EXISTS idx_sw_effective_dates ON public.store_warehouses(effective_from, effective_to);
```

---

## 3. Row-Level Security (RLS) Policies

All tables have RLS enabled and integrate with the existing security helper functions:

```sql
-- Enable RLS
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_service_branches ENABLE ROW LEVEL SECURITY;

-- 1. STORES Policies
CREATE POLICY "stores_service_role_all" ON public.stores 
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "stores_select_scoped" ON public.stores 
    FOR SELECT TO authenticated 
    USING (
        public.has_permission('organization.store.view', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
        AND deleted_at IS NULL
    );

CREATE POLICY "stores_insert_scoped" ON public.stores 
    FOR INSERT TO authenticated 
    WITH CHECK (
        public.has_permission('organization.store.create', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
    );

CREATE POLICY "stores_update_scoped" ON public.stores 
    FOR UPDATE TO authenticated 
    USING (
        public.has_permission('organization.store.update', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
    )
    WITH CHECK (
        public.has_permission('organization.store.update', branch_id, NULL)
        AND public.has_branch_scope(branch_id)
    );

-- 2. STORE_WAREHOUSES Policies
CREATE POLICY "store_warehouses_service_role_all" ON public.store_warehouses 
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "store_warehouses_select_scoped" ON public.store_warehouses 
    FOR SELECT TO authenticated 
    USING (
        EXISTS (
            SELECT 1 FROM public.stores s 
            WHERE s.id = store_id 
              AND public.has_branch_scope(s.branch_id)
        )
        OR public.has_warehouse_scope(warehouse_id)
    );

CREATE POLICY "store_warehouses_modify_scoped" ON public.store_warehouses 
    FOR ALL TO authenticated 
    USING (
        public.has_permission('organization.store.assign_warehouse', NULL, warehouse_id)
        OR public.has_permission('organization.store.approve_assignment', NULL, warehouse_id)
    )
    WITH CHECK (
        public.has_permission('organization.store.assign_warehouse', NULL, warehouse_id)
        OR public.has_permission('organization.store.approve_assignment', NULL, warehouse_id)
    );

-- 3. WAREHOUSE_SERVICE_BRANCHES Policies
CREATE POLICY "wsb_service_role_all" ON public.warehouse_service_branches 
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "wsb_select_scoped" ON public.warehouse_service_branches 
    FOR SELECT TO authenticated 
    USING (
        public.has_branch_scope(branch_id) OR public.has_warehouse_scope(warehouse_id)
    );

CREATE POLICY "wsb_modify_scoped" ON public.warehouse_service_branches 
    FOR ALL TO authenticated 
    USING (
        public.has_permission('organization.warehouse.manage_service_branches', branch_id, warehouse_id)
    )
    WITH CHECK (
        public.has_permission('organization.warehouse.manage_service_branches', branch_id, warehouse_id)
    );
```

---

## 4. State Machines & Operational Lifecycles

### 4.1 Store Operational Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create Store
    DRAFT --> ACTIVE : Validate Branch & Default Sales Warehouse
    ACTIVE --> INACTIVE : Deactivate (No open shifts/orders)
    INACTIVE --> ACTIVE : Reactivate (Re-validate defaults)
    ACTIVE --> DELETED : Soft Delete (deleted_at timestamp)
    INACTIVE --> DELETED : Soft Delete (deleted_at timestamp)
    DELETED --> [*]
```

### 4.2 Warehouse Assignment Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING : Submit Assignment (Cross-Branch or Central)
    [*] --> APPROVED : Local Branch Warehouse (Auto-approved if same branch)
    PENDING --> APPROVED : Authorized Manager Sign-off
    PENDING --> REJECTED : Manager Rejection with Reason
    APPROVED --> INACTIVE : Controlled Deactivation
    INACTIVE --> APPROVED : Reactivate Assignment
```

---

## 5. Prisma Schema Additions

The `prisma/schema.prisma` file will incorporate the following model definitions:

```prisma
enum StoreType {
  RETAIL
  ONLINE
  WHOLESALE
}

enum AssignmentApprovalStatus {
  PENDING
  APPROVED
  REJECTED
}

model Store {
  id                  String     @id @default(uuid())
  branchId            BigInt     @map("branch_id")
  storeCode           String     @map("store_code") @db.VarChar(40)
  name                String     @db.VarChar(150)
  storeType           StoreType  @default(RETAIL) @map("store_type")
  description         String?    @db.Text
  addressId           BigInt?    @map("address_id")
  phone               String?    @db.VarChar(30)
  email               String?    @db.VarChar(150)
  currencyId          Int        @map("currency_id") @db.SmallInt
  allowPosSales       Boolean    @default(true) @map("allow_pos_sales")
  allowOnlineOrders   Boolean    @default(false) @map("allow_online_orders")
  allowReturns        Boolean    @default(true) @map("allow_returns")
  allowNegativeStock  Boolean    @default(false) @map("allow_negative_stock")
  isDefault           Boolean    @default(false) @map("is_default")
  isActive            Boolean    @default(true) @map("is_active")
  createdByEmployeeId BigInt?    @map("created_by_employee_id")
  updatedByEmployeeId BigInt?    @map("updated_by_employee_id")
  createdAt           DateTime   @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt           DateTime   @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)
  deletedAt           DateTime?  @map("deleted_at") @db.Timestamptz(6)

  branch            Branch            @relation(fields: [branchId], references: [id], onDelete: Restrict)
  address           Address?          @relation(fields: [addressId], references: [id], onDelete: SetNull)
  currency          Currency          @relation(fields: [currencyId], references: [id], onDelete: Restrict)
  createdByEmployee Employee?         @relation("StoreCreatedBy", fields: [createdByEmployeeId], references: [id], onDelete: SetNull)
  updatedByEmployee Employee?         @relation("StoreUpdatedBy", fields: [updatedByEmployeeId], references: [id], onDelete: SetNull)
  warehouses        StoreWarehouse[]
  tables            RestaurantTable[]
  orders            Order[]
  events            CalendarEvent[]

  @@unique([branchId, storeCode])
  @@index([branchId])
  @@index([storeType])
  @@index([isActive])
  @@map("stores")
}

model StoreWarehouse {
  id                           String                   @id @default(uuid())
  storeId                      String                   @map("store_id")
  warehouseId                  BigInt                   @map("warehouse_id")
  canSell                      Boolean                  @default(true) @map("can_sell")
  canFulfill                   Boolean                  @default(true) @map("can_fulfill")
  canReplenish                 Boolean                  @default(true) @map("can_replenish")
  canReceiveReturns            Boolean                  @default(true) @map("can_receive_returns")
  isDefaultSalesSource         Boolean                  @default(false) @map("is_default_sales_source")
  isDefaultFulfillmentSource   Boolean                  @default(false) @map("is_default_fulfillment_source")
  isDefaultReplenishmentSource Boolean                  @default(false) @map("is_default_replenishment_source")
  priority                     Int                      @default(1) @db.SmallInt
  approvalStatus               AssignmentApprovalStatus @default(PENDING) @map("approval_status")
  approvedById                 BigInt?                  @map("approved_by_id")
  approvedAt                   DateTime?                @map("approved_at") @db.Timestamptz(6)
  rejectionReason              String?                  @map("rejection_reason") @db.Text
  effectiveFrom                DateTime                 @default(now()) @map("effective_from") @db.Timestamptz(6)
  effectiveTo                  DateTime?                @map("effective_to") @db.Timestamptz(6)
  isActive                     Boolean                  @default(true) @map("is_active")
  createdById                  BigInt?                  @map("created_by_id")
  updatedById                  BigInt?                  @map("updated_by_id")
  createdAt                    DateTime                 @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt                    DateTime                 @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  store       Store     @relation(fields: [storeId], references: [id], onDelete: Cascade)
  warehouse   Warehouse @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  approvedBy  Employee? @relation("StoreWarehouseApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  createdBy   Employee? @relation("StoreWarehouseCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  updatedBy   Employee? @relation("StoreWarehouseUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)

  @@unique([storeId, warehouseId])
  @@index([storeId])
  @@index([warehouseId])
  @@index([approvalStatus])
  @@map("store_warehouses")
}

model WarehouseServiceBranch {
  id              String                   @id @default(uuid())
  warehouseId     BigInt                   @map("warehouse_id")
  branchId        BigInt                   @map("branch_id")
  approvalStatus  AssignmentApprovalStatus @default(PENDING) @map("approval_status")
  approvedById    BigInt?                  @map("approved_by_id")
  approvedAt      DateTime?                @map("approved_at") @db.Timestamptz(6)
  rejectionReason String?                  @map("rejection_reason") @db.Text
  isActive        Boolean                  @default(true) @map("is_active")
  createdById     BigInt?                  @map("created_by_id")
  updatedById     BigInt?                  @map("updated_by_id")
  createdAt       DateTime                 @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt       DateTime                 @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  warehouse  Warehouse @relation(fields: [warehouseId], references: [id], onDelete: Restrict)
  branch     Branch    @relation(fields: [branchId], references: [id], onDelete: Restrict)
  approvedBy Employee? @relation("WsbApprovedBy", fields: [approvedById], references: [id], onDelete: SetNull)
  createdBy  Employee? @relation("WsbCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  updatedBy  Employee? @relation("WsbUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)

  @@unique([warehouseId, branchId])
  @@index([warehouseId])
  @@index([branchId])
  @@index([approvalStatus])
  @@map("warehouse_service_branches")
}
```


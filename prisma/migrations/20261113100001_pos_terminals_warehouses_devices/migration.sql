-- ============================================================================
-- Feature 014: POS Management Module - Migration 1 (T008)
-- Terminals extensions, store-branch integrity, warehouses, employees, PINs,
-- devices, and printers.
-- ============================================================================

-- 1. Extend existing enums (must commit before new values are referenced in DML/indexes)
ALTER TYPE "PosSessionStatus" ADD VALUE IF NOT EXISTS 'FORCE_CLOSED';
ALTER TYPE "CashMovementType" ADD VALUE IF NOT EXISTS 'ADJUSTMENT';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'GIFT_CARD';

-- 2. Create new POS enums idempotently
DO $$ BEGIN
  CREATE TYPE "PosTerminalType" AS ENUM ('COUNTER', 'MOBILE', 'TABLET', 'SELF_SERVICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosTerminalStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'MAINTENANCE', 'SUSPENDED', 'DECOMMISSIONED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosWarehousePolicy" AS ENUM ('DEFAULT_ONLY', 'ALLOW_ALLOWED_LIST', 'REQUIRE_APPROVAL_NON_DEFAULT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosAvailabilityPolicy" AS ENUM ('BLOCK', 'MANAGER_APPROVAL', 'ALTERNATIVE_WAREHOUSE', 'BACKORDER', 'ALLOW_NEGATIVE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosReturnWarehousePolicy" AS ENUM ('DEFAULT_WAREHOUSE', 'ORIGINAL_SALE_WAREHOUSE', 'ANY_ALLOWED_WAREHOUSE', 'QUARANTINE_WAREHOUSE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosDeviceType" AS ENUM ('COUNTER_TERMINAL', 'TABLET', 'MOBILE_HANDHELD', 'SELF_SERVICE_KIOSK', 'BARCODE_SCANNER', 'CARD_READER', 'CUSTOMER_DISPLAY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosDeviceStatus" AS ENUM ('REGISTERED', 'ACTIVE', 'INACTIVE', 'MAINTENANCE', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosRegisterStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'RETIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosRegisterSessionStatus" AS ENUM ('OPEN', 'CLOSING', 'CLOSED', 'PENDING_VARIANCE_APPROVAL', 'RECONCILED', 'FORCE_CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosShiftStatus" AS ENUM ('ACTIVE', 'HANDED_OVER', 'ENDED', 'FORCE_ENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosSettingScope" AS ENUM ('COMPANY', 'BRANCH', 'STORE', 'TERMINAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosSettingGroup" AS ENUM ('GENERAL', 'CHECKOUT', 'PAYMENT', 'INVENTORY', 'REGISTER', 'RECEIPT', 'OFFLINE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosSuspendedCartStatus" AS ENUM ('SUSPENDED', 'RESUMED', 'COMPLETED', 'CANCELLED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosApprovalOperationType" AS ENUM (
    'MANUAL_DISCOUNT',
    'PRICE_OVERRIDE',
    'STOCK_OVERRIDE',
    'REFUND_OVERRIDE',
    'PAYMENT_VOID',
    'REGISTER_VARIANCE',
    'FORCE_CLOSE_SESSION',
    'FORCE_CLOSE_REGISTER',
    'OFFLINE_CONFLICT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PosOfflineOperationStatus" AS ENUM ('PENDING', 'SYNCING', 'SYNCED', 'CONFLICT', 'FAILED', 'RESOLVED', 'DISCARDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Stores composite unique constraint (store_id, branch_id)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_stores_id_branch'
  ) THEN
    ALTER TABLE public.stores ADD CONSTRAINT uq_stores_id_branch UNIQUE (id, branch_id);
  END IF;
END $$;

-- 4. Extend pos_terminals
ALTER TABLE public.pos_terminals
  ADD COLUMN IF NOT EXISTS terminal_type "PosTerminalType" NOT NULL DEFAULT 'COUNTER',
  ADD COLUMN IF NOT EXISTS status "PosTerminalStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS sales_channel VARCHAR(30) NOT NULL DEFAULT 'POS',
  ADD COLUMN IF NOT EXISTS default_price_list_id BIGINT REFERENCES public.price_lists(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS default_currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS receipt_template_id BIGINT REFERENCES public.invoice_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS allow_cash_sales BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allow_card_sales BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allow_returns BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allow_discounts BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS allow_offline_sales BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS warehouse_selection_policy "PosWarehousePolicy" NOT NULL DEFAULT 'DEFAULT_ONLY',
  ADD COLUMN IF NOT EXISTS inventory_availability_policy "PosAvailabilityPolicy" NOT NULL DEFAULT 'BLOCK',
  ADD COLUMN IF NOT EXISTS return_warehouse_policy "PosReturnWarehousePolicy" NOT NULL DEFAULT 'DEFAULT_WAREHOUSE',
  ADD COLUMN IF NOT EXISTS alternative_warehouse_policy "PosWarehousePolicy" NOT NULL DEFAULT 'ALLOW_ALLOWED_LIST',
  ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ(6);

-- Backfill existing terminals so historical active rows preserve ACTIVE status
UPDATE public.pos_terminals
SET status = CASE WHEN is_active = TRUE THEN 'ACTIVE'::"PosTerminalStatus" ELSE 'INACTIVE'::"PosTerminalStatus" END;

-- Replace unconditional unique constraint with partial unique index excluding soft-deleted rows
ALTER TABLE public.pos_terminals DROP CONSTRAINT IF EXISTS uq_pos_terminals_store_code;
DROP INDEX IF EXISTS uq_pos_terminals_store_code;
DROP INDEX IF EXISTS pos_terminals_store_id_terminal_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_terminals_store_code_active
  ON public.pos_terminals (store_id, terminal_code)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pos_terminals_company_store_status
  ON public.pos_terminals (company_id, store_id, status)
  WHERE deleted_at IS NULL;

-- Composite FK ensuring terminal branch matches store branch
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_pos_terminals_store_branch'
  ) THEN
    ALTER TABLE public.pos_terminals
      ADD CONSTRAINT fk_pos_terminals_store_branch
      FOREIGN KEY (store_id, branch_id)
      REFERENCES public.stores (id, branch_id)
      ON DELETE RESTRICT;
  END IF;
END $$;

-- Trigger synchronizing branch_id from store and keeping is_active aligned with status
CREATE OR REPLACE FUNCTION public.fn_sync_pos_terminal_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_store_branch_id BIGINT;
BEGIN
  SELECT s.branch_id INTO v_store_branch_id
  FROM public.stores s
  WHERE s.id = NEW.store_id;

  IF v_store_branch_id IS NULL THEN
    RAISE EXCEPTION 'Store % does not exist for POS terminal', NEW.store_id;
  END IF;

  IF NEW.branch_id IS NULL THEN
    NEW.branch_id := v_store_branch_id;
  ELSIF NEW.branch_id <> v_store_branch_id THEN
    RAISE EXCEPTION 'POS terminal branch_id (%) must match store branch_id (%)', NEW.branch_id, v_store_branch_id;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.is_active = TRUE AND NEW.status = 'DRAFT'::"PosTerminalStatus" THEN
    NEW.status := 'ACTIVE'::"PosTerminalStatus";
  END IF;

  NEW.is_active := (NEW.status = 'ACTIVE'::"PosTerminalStatus" AND NEW.deleted_at IS NULL);
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pos_terminals_integrity ON public.pos_terminals;
CREATE TRIGGER trg_pos_terminals_integrity
  BEFORE INSERT OR UPDATE ON public.pos_terminals
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_pos_terminal_integrity();

-- 5. pos_terminal_warehouses
CREATE TABLE IF NOT EXISTS public.pos_terminal_warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  warehouse_id BIGINT NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  can_sell BOOLEAN NOT NULL DEFAULT TRUE,
  can_return BOOLEAN NOT NULL DEFAULT TRUE,
  priority SMALLINT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_terminal_warehouses_pair UNIQUE (pos_terminal_id, warehouse_id),
  CONSTRAINT chk_pos_terminal_warehouses_priority CHECK (priority > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_terminal_warehouses_default_active
  ON public.pos_terminal_warehouses (pos_terminal_id)
  WHERE is_default = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_pos_terminal_warehouses_lookup
  ON public.pos_terminal_warehouses (company_id, pos_terminal_id, is_active);

CREATE OR REPLACE FUNCTION public.fn_validate_pos_terminal_warehouse()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_store_id TEXT;
  v_branch_id BIGINT;
  v_company_id BIGINT;
  v_has_store_wh BOOLEAN;
  v_wh_branch_id BIGINT;
BEGIN
  SELECT t.store_id, t.branch_id, t.company_id
  INTO v_store_id, v_branch_id, v_company_id
  FROM public.pos_terminals t
  WHERE t.id = NEW.pos_terminal_id;

  IF v_store_id IS NULL THEN
    RAISE EXCEPTION 'POS terminal % not found', NEW.pos_terminal_id;
  END IF;

  NEW.company_id := v_company_id;

  SELECT EXISTS (
    SELECT 1 FROM public.store_warehouses sw WHERE sw.store_id = v_store_id
  ) INTO v_has_store_wh;

  IF NOT (
    EXISTS (
      SELECT 1 FROM public.store_warehouses sw
      WHERE sw.store_id = v_store_id
        AND sw.warehouse_id = NEW.warehouse_id
        AND sw.is_active = TRUE
        AND sw.approval_status = 'APPROVED'
    )
    OR EXISTS (
      SELECT 1 FROM public.warehouse_service_branches wsb
      WHERE wsb.branch_id = v_branch_id
        AND wsb.warehouse_id = NEW.warehouse_id
        AND wsb.is_active = TRUE
        AND wsb.approval_status = 'APPROVED'
    )
    OR (
      NOT v_has_store_wh
      AND EXISTS (
        SELECT 1 FROM public.warehouses w
        WHERE w.id = NEW.warehouse_id AND w.branch_id = v_branch_id
      )
    )
  ) THEN
    SELECT w.branch_id INTO v_wh_branch_id FROM public.warehouses w WHERE w.id = NEW.warehouse_id;
    RAISE EXCEPTION 'Warehouse % (branch %) is not authorized for POS terminal % (store %, branch %)',
      NEW.warehouse_id, v_wh_branch_id, NEW.pos_terminal_id, v_store_id, v_branch_id;
  END IF;

  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_pos_terminal_warehouse ON public.pos_terminal_warehouses;
CREATE TRIGGER trg_validate_pos_terminal_warehouse
  BEFORE INSERT OR UPDATE ON public.pos_terminal_warehouses
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_validate_pos_terminal_warehouse();

-- Backfill pos_terminal_warehouses safely for existing terminals whose warehouse is valid
INSERT INTO public.pos_terminal_warehouses (company_id, pos_terminal_id, warehouse_id, is_default, can_sell, can_return, priority, is_active)
SELECT t.company_id, t.id, t.assigned_warehouse_id, TRUE, TRUE, TRUE, 1, TRUE
FROM public.pos_terminals t
JOIN public.warehouses w ON w.id = t.assigned_warehouse_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.pos_terminal_warehouses ptw
  WHERE ptw.pos_terminal_id = t.id AND ptw.warehouse_id = t.assigned_warehouse_id
)
  AND (
    EXISTS (
      SELECT 1 FROM public.store_warehouses sw
      WHERE sw.store_id = t.store_id AND sw.warehouse_id = t.assigned_warehouse_id AND sw.is_active = TRUE AND sw.approval_status = 'APPROVED'
    )
    OR EXISTS (
      SELECT 1 FROM public.warehouse_service_branches wsb
      WHERE wsb.branch_id = t.branch_id AND wsb.warehouse_id = t.assigned_warehouse_id AND wsb.is_active = TRUE AND wsb.approval_status = 'APPROVED'
    )
    OR (
      NOT EXISTS (SELECT 1 FROM public.store_warehouses sw2 WHERE sw2.store_id = t.store_id)
      AND w.branch_id = t.branch_id
    )
  );

-- 6. pos_terminal_employees
CREATE TABLE IF NOT EXISTS public.pos_terminal_employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  assigned_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  valid_from TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  valid_until TIMESTAMPTZ(6),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  revoked_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ(6),
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_terminal_emp_validity CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_terminal_employees_active
  ON public.pos_terminal_employees (pos_terminal_id, employee_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_pos_terminal_employees_abac
  ON public.pos_terminal_employees (employee_id, pos_terminal_id, is_active, valid_from, valid_until);

-- 7. employee_pos_credentials (Strict isolation - hashed scrypt PINs only)
CREATE TABLE IF NOT EXISTS public.employee_pos_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  employee_id BIGINT NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  pin_length SMALLINT NOT NULL DEFAULT 4,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ(6),
  last_failed_at TIMESTAMPTZ(6),
  last_verified_at TIMESTAMPTZ(6),
  pin_updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_emp_pos_cred_pin_length CHECK (pin_length BETWEEN 4 AND 12),
  CONSTRAINT chk_emp_pos_cred_attempts CHECK (failed_attempts >= 0)
);

CREATE INDEX IF NOT EXISTS idx_emp_pos_credentials_lockout
  ON public.employee_pos_credentials (company_id, locked_until);

-- 8. pos_devices
CREATE TABLE IF NOT EXISTS public.pos_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT REFERENCES public.pos_terminals(id) ON DELETE SET NULL,
  device_code VARCHAR(50) NOT NULL,
  device_name VARCHAR(150) NOT NULL,
  device_type "PosDeviceType" NOT NULL,
  serial_number VARCHAR(100),
  hardware_fingerprint VARCHAR(150),
  ip_address VARCHAR(45),
  app_version VARCHAR(40),
  status "PosDeviceStatus" NOT NULL DEFAULT 'REGISTERED',
  last_seen_at TIMESTAMPTZ(6),
  registered_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  revoked_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ(6),
  revocation_reason TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_devices_company_code UNIQUE (company_id, device_code),
  CONSTRAINT fk_pos_devices_store_branch FOREIGN KEY (store_id, branch_id) REFERENCES public.stores(id, branch_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_devices_serial_active
  ON public.pos_devices (company_id, serial_number)
  WHERE serial_number IS NOT NULL AND status <> 'REVOKED';

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_devices_fingerprint_active
  ON public.pos_devices (company_id, hardware_fingerprint)
  WHERE hardware_fingerprint IS NOT NULL AND status <> 'REVOKED';

CREATE INDEX IF NOT EXISTS idx_pos_devices_store_status
  ON public.pos_devices (company_id, store_id, status);

-- 9. pos_terminal_printers
CREATE TABLE IF NOT EXISTS public.pos_terminal_printers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  pos_device_id UUID REFERENCES public.pos_devices(id) ON DELETE SET NULL,
  printer_name VARCHAR(100) NOT NULL,
  connection_type VARCHAR(20) NOT NULL,
  ip_address VARCHAR(45),
  port INTEGER,
  paper_size "DocumentLayoutFormat" NOT NULL DEFAULT 'THERMAL_80MM',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  auto_print_receipt BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_printer_conn_type CHECK (connection_type IN ('USB', 'NETWORK', 'BLUETOOTH', 'BROWSER'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_terminal_printers_default_active
  ON public.pos_terminal_printers (pos_terminal_id)
  WHERE is_default = TRUE AND is_active = TRUE;

-- 10. Comments
COMMENT ON TABLE public.pos_terminal_warehouses IS 'Authorized fulfillment and return warehouses mapped per POS terminal';
COMMENT ON TABLE public.pos_terminal_employees IS 'Time-bounded employee assignments to POS terminals with audit trail';
COMMENT ON TABLE public.employee_pos_credentials IS 'Isolated salted scrypt PIN hashes and lockout counters; inaccessible to client RLS';
COMMENT ON TABLE public.pos_devices IS 'Registered physical POS hardware terminals, scanners, card readers, and kiosks';
COMMENT ON TABLE public.pos_terminal_printers IS 'Printer & receipt peripheral profiles assigned to POS terminals';


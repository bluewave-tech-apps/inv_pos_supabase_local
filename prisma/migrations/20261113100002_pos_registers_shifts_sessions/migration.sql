-- ============================================================================
-- Feature 014: POS Management Module - Migration 2 (T009)
-- Cash registers, terminal-register pairings, register sessions, employee shifts,
-- POS session & cash movement evolution, concurrency indexes & immutability.
-- ============================================================================

-- 1. pos_cash_registers
CREATE TABLE IF NOT EXISTS public.pos_cash_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  register_code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  status "PosRegisterStatus" NOT NULL DEFAULT 'ACTIVE',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_cash_registers_store_code UNIQUE (store_id, register_code),
  CONSTRAINT fk_pos_cash_registers_store_branch FOREIGN KEY (store_id, branch_id) REFERENCES public.stores(id, branch_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_pos_cash_registers_company_branch
  ON public.pos_cash_registers (company_id, branch_id, status);

-- 2. pos_terminal_registers (Flexible terminal <-> cash register pairing)
CREATE TABLE IF NOT EXISTS public.pos_terminal_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  cash_register_id UUID NOT NULL REFERENCES public.pos_cash_registers(id) ON DELETE RESTRICT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_pos_terminal_registers_pair UNIQUE (pos_terminal_id, cash_register_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_terminal_registers_default_active
  ON public.pos_terminal_registers (pos_terminal_id)
  WHERE is_default = TRUE AND is_active = TRUE;

-- 3. pos_register_sessions
CREATE TABLE IF NOT EXISTS public.pos_register_sessions (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  cash_register_id UUID NOT NULL REFERENCES public.pos_cash_registers(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT REFERENCES public.pos_terminals(id) ON DELETE SET NULL,
  opened_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  closed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reconciled_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  force_closed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  opened_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMPTZ(6),
  reconciled_at TIMESTAMPTZ(6),
  status "PosRegisterSessionStatus" NOT NULL DEFAULT 'OPEN',
  opening_balance DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  cash_sales_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  cash_refunds_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  cash_in_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  cash_out_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  adjustment_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  expected_cash DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  actual_cash DECIMAL(18, 4),
  cash_variance DECIMAL(18, 4),
  closing_notes TEXT,
  force_close_reason TEXT,
  variance_approved BOOLEAN,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_reg_sess_opening CHECK (opening_balance >= 0),
  CONSTRAINT chk_pos_reg_sess_sales CHECK (cash_sales_total >= 0),
  CONSTRAINT chk_pos_reg_sess_refunds CHECK (cash_refunds_total >= 0),
  CONSTRAINT chk_pos_reg_sess_in CHECK (cash_in_total >= 0),
  CONSTRAINT chk_pos_reg_sess_out CHECK (cash_out_total >= 0)
);

-- Enforce single active OPEN/CLOSING register session per cash register
CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_register_sessions_open_register
  ON public.pos_register_sessions (cash_register_id)
  WHERE status IN ('OPEN', 'CLOSING');

CREATE INDEX IF NOT EXISTS idx_pos_register_sessions_reporting
  ON public.pos_register_sessions (company_id, branch_id, opened_at DESC);

-- 4. Extend pos_sessions
ALTER TABLE public.pos_sessions
  ADD COLUMN IF NOT EXISTS device_id UUID REFERENCES public.pos_devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS register_session_id BIGINT REFERENCES public.pos_register_sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS started_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS ended_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS force_closed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS force_close_reason TEXT,
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE public.pos_sessions
SET started_by_employee_id = cashier_employee_id
WHERE started_by_employee_id IS NULL;

-- Concurrency-safe guarantee: max 1 active OPEN POS session per terminal
CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_sessions_open_terminal
  ON public.pos_sessions (terminal_id)
  WHERE status = 'OPEN';

CREATE INDEX IF NOT EXISTS idx_pos_sessions_register_session
  ON public.pos_sessions (register_session_id);

-- 5. pos_employee_shifts
CREATE TABLE IF NOT EXISTS public.pos_employee_shifts (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  branch_id BIGINT NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  store_id TEXT NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  pos_terminal_id TEXT NOT NULL REFERENCES public.pos_terminals(id) ON DELETE RESTRICT,
  pos_session_id BIGINT REFERENCES public.pos_sessions(id) ON DELETE SET NULL,
  register_session_id BIGINT REFERENCES public.pos_register_sessions(id) ON DELETE SET NULL,
  employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  handed_over_from_shift_id BIGINT REFERENCES public.pos_employee_shifts(id) ON DELETE SET NULL,
  handed_over_to_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  status "PosShiftStatus" NOT NULL DEFAULT 'ACTIVE',
  started_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TIMESTAMPTZ(6),
  sales_count INTEGER NOT NULL DEFAULT 0,
  sales_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  returns_total DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_pos_shifts_sales_count CHECK (sales_count >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_employee_shifts_active
  ON public.pos_employee_shifts (pos_terminal_id, employee_id)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_pos_employee_shifts_reporting
  ON public.pos_employee_shifts (company_id, employee_id, started_at DESC);

-- 6. Extend pos_session_cash_movements & make append-only immutable
ALTER TABLE public.pos_session_cash_movements
  ALTER COLUMN pos_session_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS register_session_id BIGINT REFERENCES public.pos_register_sessions(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS performed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS reference_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS reference_id VARCHAR(100);

ALTER TABLE public.pos_session_cash_movements
  DROP CONSTRAINT IF EXISTS chk_pos_session_cash_movements_amount,
  DROP CONSTRAINT IF EXISTS chk_pos_cash_movement_target;

ALTER TABLE public.pos_session_cash_movements
  ADD CONSTRAINT chk_pos_cash_movement_target CHECK (register_session_id IS NOT NULL OR pos_session_id IS NOT NULL),
  ADD CONSTRAINT chk_pos_session_cash_movements_amount CHECK (
    (movement_type = 'ADJUSTMENT'::"CashMovementType" AND amount <> 0)
    OR (movement_type = 'OPENING_FLOAT'::"CashMovementType" AND amount >= 0)
    OR (amount > 0)
  );

CREATE INDEX IF NOT EXISTS idx_pos_session_cash_movements_register
  ON public.pos_session_cash_movements (register_session_id, created_at);

CREATE OR REPLACE FUNCTION public.fn_prevent_pos_cash_movement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'pos_session_cash_movements is append-only immutable; post a compensating movement instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_pos_cash_movements ON public.pos_session_cash_movements;
CREATE TRIGGER trg_immutable_pos_cash_movements
  BEFORE UPDATE OR DELETE ON public.pos_session_cash_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_pos_cash_movement_mutation();

-- 7. Comments
COMMENT ON TABLE public.pos_cash_registers IS 'Store-level cash registers separated from logical POS terminals';
COMMENT ON TABLE public.pos_terminal_registers IS 'Flexible mapping between POS terminals and store cash registers';
COMMENT ON TABLE public.pos_register_sessions IS 'Financial drawer lifecycle and variance reconciliation ledger';
COMMENT ON TABLE public.pos_employee_shifts IS 'Cashier working shifts and shift-handover chain independent of drawer sessions';


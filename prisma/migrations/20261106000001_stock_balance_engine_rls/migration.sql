-- =============================================================================
-- Migration: 20261106000001_stock_balance_engine_rls
-- Description: Row-Level Security Policies for Stock Balance & Posting Engine
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- 0. Revoke unsafe write privileges from public/authenticated on immutable ledger
REVOKE UPDATE, DELETE ON public.inventory_ledger_entries FROM PUBLIC, authenticated;

-- 1. Enable RLS on all 9 tables
ALTER TABLE public.stock_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transaction_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transaction_line_serials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_reservation_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_reconciliation_lines ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DROP POLICY IF EXISTS "stock_balances_service_role_all" ON public.stock_balances;
CREATE POLICY "stock_balances_service_role_all" ON public.stock_balances
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_transactions_service_role_all" ON public.inventory_transactions;
CREATE POLICY "inventory_transactions_service_role_all" ON public.inventory_transactions
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_tx_lines_service_role_all" ON public.inventory_transaction_lines;
CREATE POLICY "inventory_tx_lines_service_role_all" ON public.inventory_transaction_lines
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "tx_line_serials_service_role_all" ON public.inventory_transaction_line_serials;
CREATE POLICY "tx_line_serials_service_role_all" ON public.inventory_transaction_line_serials
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_ledger_service_role_all" ON public.inventory_ledger_entries;
CREATE POLICY "inventory_ledger_service_role_all" ON public.inventory_ledger_entries
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stock_reservations_service_role_all" ON public.stock_reservations;
CREATE POLICY "stock_reservations_service_role_all" ON public.stock_reservations
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stock_reservation_lines_service_role_all" ON public.stock_reservation_lines;
CREATE POLICY "stock_reservation_lines_service_role_all" ON public.stock_reservation_lines
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stock_reconciliations_service_role_all" ON public.stock_reconciliations;
CREATE POLICY "stock_reconciliations_service_role_all" ON public.stock_reconciliations
    FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "stock_reconciliation_lines_service_role_all" ON public.stock_reconciliation_lines;
CREATE POLICY "stock_reconciliation_lines_service_role_all" ON public.stock_reconciliation_lines
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. AUTHENTICATED SELECT POLICIES (Zero-Trust Scoping)

-- Stock Balances
DROP POLICY IF EXISTS "stock_balances_select_policy" ON public.stock_balances;
CREATE POLICY "stock_balances_select_policy" ON public.stock_balances
    FOR SELECT TO authenticated
    USING (
        company_id = public.current_company_id()
        AND public.has_warehouse_scope(warehouse_id)
        AND (public.has_permission('inventory.stock.view') OR public.has_permission('inventory.items.view'))
    );

-- Inventory Transactions
DROP POLICY IF EXISTS "inventory_transactions_select_policy" ON public.inventory_transactions;
CREATE POLICY "inventory_transactions_select_policy" ON public.inventory_transactions
    FOR SELECT TO authenticated
    USING (
        company_id = public.current_company_id()
        AND public.has_warehouse_scope(warehouse_id)
        AND (
            public.has_permission('inventory.stock.view')
            OR public.has_permission('inventory.transfers.view')
            OR public.has_permission('inventory.adjustments.view')
        )
    );

-- Inventory Transaction Lines
DROP POLICY IF EXISTS "inventory_tx_lines_select_policy" ON public.inventory_transaction_lines;
CREATE POLICY "inventory_tx_lines_select_policy" ON public.inventory_transaction_lines
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.inventory_transactions it
            WHERE it.id = inventory_transaction_lines.transaction_id
              AND it.company_id = public.current_company_id()
              AND public.has_warehouse_scope(it.warehouse_id)
        )
    );

-- Inventory Transaction Line Serials
DROP POLICY IF EXISTS "tx_line_serials_select_policy" ON public.inventory_transaction_line_serials;
CREATE POLICY "tx_line_serials_select_policy" ON public.inventory_transaction_line_serials
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.inventory_transaction_lines itl
            JOIN public.inventory_transactions it ON it.id = itl.transaction_id
            WHERE itl.id = inventory_transaction_line_serials.transaction_line_id
              AND it.company_id = public.current_company_id()
              AND public.has_warehouse_scope(it.warehouse_id)
        )
    );

-- Inventory Ledger Entries (Read-Only)
DROP POLICY IF EXISTS "inventory_ledger_select_policy" ON public.inventory_ledger_entries;
CREATE POLICY "inventory_ledger_select_policy" ON public.inventory_ledger_entries
    FOR SELECT TO authenticated
    USING (
        company_id = public.current_company_id()
        AND public.has_warehouse_scope(warehouse_id)
        AND (public.has_permission('inventory.stock.view') OR public.has_permission('inventory.movements.view'))
    );

-- Stock Reservations
DROP POLICY IF EXISTS "stock_reservations_select_policy" ON public.stock_reservations;
CREATE POLICY "stock_reservations_select_policy" ON public.stock_reservations
    FOR SELECT TO authenticated
    USING (
        company_id = public.current_company_id()
        AND (
            public.has_permission('inventory.stock.view')
            OR public.has_permission('inventory.adjustments.view')
        )
    );

-- Stock Reservation Lines
DROP POLICY IF EXISTS "stock_reservation_lines_select_policy" ON public.stock_reservation_lines;
CREATE POLICY "stock_reservation_lines_select_policy" ON public.stock_reservation_lines
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stock_reservations sr
            WHERE sr.id = stock_reservation_lines.reservation_id
              AND sr.company_id = public.current_company_id()
        )
    );

-- Stock Reconciliations
DROP POLICY IF EXISTS "stock_reconciliations_select_policy" ON public.stock_reconciliations;
CREATE POLICY "stock_reconciliations_select_policy" ON public.stock_reconciliations
    FOR SELECT TO authenticated
    USING (
        company_id = public.current_company_id()
        AND public.has_warehouse_scope(warehouse_id)
        AND (
            public.has_permission('inventory.stock.view')
            OR public.has_permission('inventory.adjustments.view')
        )
    );

-- Stock Reconciliation Lines
DROP POLICY IF EXISTS "stock_reconciliation_lines_select_policy" ON public.stock_reconciliation_lines;
CREATE POLICY "stock_reconciliation_lines_select_policy" ON public.stock_reconciliation_lines
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.stock_reconciliations srec
            WHERE srec.id = stock_reconciliation_lines.reconciliation_id
              AND srec.company_id = public.current_company_id()
              AND public.has_warehouse_scope(srec.warehouse_id)
        )
    );


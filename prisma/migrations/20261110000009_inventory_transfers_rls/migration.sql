-- =============================================================================
-- Migration: 20261110000009_inventory_transfers_rls
-- Description: Supabase Row-Level Security (RLS) policies and helper functions
--              for Inventory Balance Transfer Module tables (Phase 11)
-- =============================================================================

-- 0. Revoke unsafe write privileges on immutable transfer status history
REVOKE UPDATE, DELETE ON public.inventory_transfer_status_history FROM PUBLIC, authenticated;
REVOKE DELETE ON public.inventory_transfer_dispatches FROM PUBLIC, authenticated;
REVOKE DELETE ON public.inventory_transfer_receipts FROM PUBLIC, authenticated;

-- 1. Enable RLS on all 11 Phase 11 transfer tables
ALTER TABLE public.inventory_transfer_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_pickings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_picking_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_dispatch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_receipt_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfer_status_history ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'inventory_transfer_settings',
    'inventory_transfers',
    'inventory_transfer_items',
    'inventory_transfer_pickings',
    'inventory_transfer_picking_items',
    'inventory_transfer_dispatches',
    'inventory_transfer_dispatch_items',
    'inventory_transfer_receipts',
    'inventory_transfer_receipt_items',
    'inventory_transfer_exceptions',
    'inventory_transfer_status_history'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 3. Security Helper Function: Check if current employee can access a transfer
CREATE OR REPLACE FUNCTION public.can_access_transfer(p_transfer_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.inventory_transfers it
    WHERE it.id = p_transfer_id
      AND it.company_id = public.current_company_id()
      AND (
        public.has_warehouse_scope(it.source_warehouse_id)
        OR public.has_warehouse_scope(it.destination_warehouse_id)
      )
  );
END;
$$;

-- 4. AUTHENTICATED POLICIES

-- 4.1 inventory_transfer_settings
DROP POLICY IF EXISTS "inventory_transfer_settings_select" ON public.inventory_transfer_settings;
CREATE POLICY "inventory_transfer_settings_select" ON public.inventory_transfer_settings
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS "inventory_transfer_settings_modify" ON public.inventory_transfer_settings;
CREATE POLICY "inventory_transfer_settings_modify" ON public.inventory_transfer_settings
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('transfers.settings.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('transfers.settings.manage')
  );

-- 4.2 inventory_transfers
DROP POLICY IF EXISTS "inventory_transfers_select" ON public.inventory_transfers;
CREATE POLICY "inventory_transfers_select" ON public.inventory_transfers
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_warehouse_scope(source_warehouse_id)
      OR public.has_warehouse_scope(destination_warehouse_id)
    )
    AND (
      public.has_permission('transfers.request.view')
      OR public.has_permission('inventory.transfers.view')
    )
  );

DROP POLICY IF EXISTS "inventory_transfers_insert" ON public.inventory_transfers;
CREATE POLICY "inventory_transfers_insert" ON public.inventory_transfers
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_warehouse_scope(source_warehouse_id)
      OR public.has_warehouse_scope(destination_warehouse_id)
    )
    AND (
      public.has_permission('transfers.request.create')
      OR public.has_permission('inventory.transfers.create')
    )
  );

DROP POLICY IF EXISTS "inventory_transfers_update" ON public.inventory_transfers;
CREATE POLICY "inventory_transfers_update" ON public.inventory_transfers
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_warehouse_scope(source_warehouse_id)
      OR public.has_warehouse_scope(destination_warehouse_id)
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
  );

DROP POLICY IF EXISTS "inventory_transfers_delete" ON public.inventory_transfers;
CREATE POLICY "inventory_transfers_delete" ON public.inventory_transfers
  FOR DELETE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND status = 'DRAFT'
    AND (
      requested_by_employee_id = public.current_employee_id()
      OR public.has_permission('transfers.request.delete')
    )
  );

-- 4.3 inventory_transfer_items
DROP POLICY IF EXISTS "inventory_transfer_items_all" ON public.inventory_transfer_items;
CREATE POLICY "inventory_transfer_items_all" ON public.inventory_transfer_items
  FOR ALL TO authenticated
  USING (public.can_access_transfer(transfer_id))
  WITH CHECK (public.can_access_transfer(transfer_id));

-- 4.4 inventory_transfer_pickings & items
DROP POLICY IF EXISTS "inventory_transfer_pickings_all" ON public.inventory_transfer_pickings;
CREATE POLICY "inventory_transfer_pickings_all" ON public.inventory_transfer_pickings
  FOR ALL TO authenticated
  USING (public.can_access_transfer(transfer_id))
  WITH CHECK (public.can_access_transfer(transfer_id));

DROP POLICY IF EXISTS "inventory_transfer_picking_items_all" ON public.inventory_transfer_picking_items;
CREATE POLICY "inventory_transfer_picking_items_all" ON public.inventory_transfer_picking_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.inventory_transfer_pickings p
      WHERE p.id = inventory_transfer_picking_items.picking_id
        AND public.can_access_transfer(p.transfer_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.inventory_transfer_pickings p
      WHERE p.id = inventory_transfer_picking_items.picking_id
        AND public.can_access_transfer(p.transfer_id)
    )
  );

-- 4.5 inventory_transfer_dispatches & items (Immutable once posted: SELECT & INSERT only, status update for receiving)
DROP POLICY IF EXISTS "inventory_transfer_dispatches_select" ON public.inventory_transfer_dispatches;
CREATE POLICY "inventory_transfer_dispatches_select" ON public.inventory_transfer_dispatches
  FOR SELECT TO authenticated
  USING (public.can_access_transfer(transfer_id));

DROP POLICY IF EXISTS "inventory_transfer_dispatches_insert" ON public.inventory_transfer_dispatches;
CREATE POLICY "inventory_transfer_dispatches_insert" ON public.inventory_transfer_dispatches
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.inventory_transfers it
      WHERE it.id = inventory_transfer_dispatches.transfer_id
        AND it.company_id = public.current_company_id()
        AND public.has_warehouse_scope(it.source_warehouse_id)
        AND (
          public.has_permission('transfers.dispatch.post')
          OR public.has_permission('inventory.transfers.dispatch')
        )
    )
  );

DROP POLICY IF EXISTS "inventory_transfer_dispatch_items_select" ON public.inventory_transfer_dispatch_items;
CREATE POLICY "inventory_transfer_dispatch_items_select" ON public.inventory_transfer_dispatch_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.inventory_transfer_dispatches d
      WHERE d.id = inventory_transfer_dispatch_items.dispatch_id
        AND public.can_access_transfer(d.transfer_id)
    )
  );

DROP POLICY IF EXISTS "inventory_transfer_dispatch_items_insert" ON public.inventory_transfer_dispatch_items;
CREATE POLICY "inventory_transfer_dispatch_items_insert" ON public.inventory_transfer_dispatch_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.inventory_transfer_dispatches d
      WHERE d.id = inventory_transfer_dispatch_items.dispatch_id
        AND public.can_access_transfer(d.transfer_id)
    )
  );

-- 4.6 inventory_transfer_receipts & items
DROP POLICY IF EXISTS "inventory_transfer_receipts_select" ON public.inventory_transfer_receipts;
CREATE POLICY "inventory_transfer_receipts_select" ON public.inventory_transfer_receipts
  FOR SELECT TO authenticated
  USING (public.can_access_transfer(transfer_id));

DROP POLICY IF EXISTS "inventory_transfer_receipts_insert" ON public.inventory_transfer_receipts;
CREATE POLICY "inventory_transfer_receipts_insert" ON public.inventory_transfer_receipts
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.inventory_transfers it
      WHERE it.id = inventory_transfer_receipts.transfer_id
        AND it.company_id = public.current_company_id()
        AND public.has_warehouse_scope(it.destination_warehouse_id)
        AND (
          public.has_permission('transfers.receiving.post')
          OR public.has_permission('inventory.transfers.receive')
        )
    )
  );

DROP POLICY IF EXISTS "inventory_transfer_receipt_items_select" ON public.inventory_transfer_receipt_items;
CREATE POLICY "inventory_transfer_receipt_items_select" ON public.inventory_transfer_receipt_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.inventory_transfer_receipts r
      WHERE r.id = inventory_transfer_receipt_items.receipt_id
        AND public.can_access_transfer(r.transfer_id)
    )
  );

DROP POLICY IF EXISTS "inventory_transfer_receipt_items_insert" ON public.inventory_transfer_receipt_items;
CREATE POLICY "inventory_transfer_receipt_items_insert" ON public.inventory_transfer_receipt_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.inventory_transfer_receipts r
      WHERE r.id = inventory_transfer_receipt_items.receipt_id
        AND public.can_access_transfer(r.transfer_id)
    )
  );

-- 4.7 inventory_transfer_exceptions
DROP POLICY IF EXISTS "inventory_transfer_exceptions_select" ON public.inventory_transfer_exceptions;
CREATE POLICY "inventory_transfer_exceptions_select" ON public.inventory_transfer_exceptions
  FOR SELECT TO authenticated
  USING (public.can_access_transfer(transfer_id));

DROP POLICY IF EXISTS "inventory_transfer_exceptions_insert" ON public.inventory_transfer_exceptions;
CREATE POLICY "inventory_transfer_exceptions_insert" ON public.inventory_transfer_exceptions
  FOR INSERT TO authenticated
  WITH CHECK (public.can_access_transfer(transfer_id));

DROP POLICY IF EXISTS "inventory_transfer_exceptions_update" ON public.inventory_transfer_exceptions;
CREATE POLICY "inventory_transfer_exceptions_update" ON public.inventory_transfer_exceptions
  FOR UPDATE TO authenticated
  USING (
    public.can_access_transfer(transfer_id)
    AND (
      public.has_permission('transfers.exception.investigate')
      OR public.has_permission('transfers.exception.resolve')
    )
  )
  WITH CHECK (public.can_access_transfer(transfer_id));

-- 4.8 inventory_transfer_status_history (Append-only: SELECT and INSERT only)
DROP POLICY IF EXISTS "inventory_transfer_status_history_select" ON public.inventory_transfer_status_history;
CREATE POLICY "inventory_transfer_status_history_select" ON public.inventory_transfer_status_history
  FOR SELECT TO authenticated
  USING (public.can_access_transfer(transfer_id));

DROP POLICY IF EXISTS "inventory_transfer_status_history_insert" ON public.inventory_transfer_status_history;
CREATE POLICY "inventory_transfer_status_history_insert" ON public.inventory_transfer_status_history
  FOR INSERT TO authenticated
  WITH CHECK (public.can_access_transfer(transfer_id));


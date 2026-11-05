-- =============================================================================
-- Migration: 20261105000001_inventory_items_rls
-- Description: Row-Level Security Policies & Immutability Triggers for Inventory Items
-- PostgreSQL 15+ / Supabase
-- =============================================================================

-- 0. Immutability Trigger for Audit Logs and Reorder Policy History
CREATE OR REPLACE FUNCTION public.prevent_inventory_audit_modification()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit log and policy history records are immutable and cannot be modified or deleted (table=%)', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_inventory_audit_logs ON public.inventory_item_audit_logs;
CREATE TRIGGER trg_immutable_inventory_audit_logs
  BEFORE UPDATE OR DELETE ON public.inventory_item_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_inventory_audit_modification();

DROP TRIGGER IF EXISTS trg_immutable_reorder_policy_history ON public.inventory_reorder_policy_history;
CREATE TRIGGER trg_immutable_reorder_policy_history
  BEFORE UPDATE OR DELETE ON public.inventory_reorder_policy_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_inventory_audit_modification();

-- Revoke direct UPDATE and DELETE privileges from public and authenticated roles
REVOKE UPDATE, DELETE ON public.inventory_item_audit_logs FROM PUBLIC, authenticated;
REVOKE UPDATE, DELETE ON public.inventory_reorder_policy_history FROM PUBLIC, authenticated;

-- 1. Enable RLS across all 10 tables
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_item_tracking_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_item_warehouse_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reorder_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reorder_policy_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_item_storage_constraints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_serial_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_item_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_item_audit_logs ENABLE ROW LEVEL SECURITY;

-- 2. INVENTORY_ITEMS Policies
DROP POLICY IF EXISTS "inventory_items_service_role_all" ON public.inventory_items;
CREATE POLICY "inventory_items_service_role_all" ON public.inventory_items
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_items_select_policy" ON public.inventory_items;
CREATE POLICY "inventory_items_select_policy" ON public.inventory_items
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('inventory.items.view') OR public.has_permission('inventory.stock.view'))
  );

DROP POLICY IF EXISTS "inventory_items_insert_policy" ON public.inventory_items;
CREATE POLICY "inventory_items_insert_policy" ON public.inventory_items
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.items.create')
  );

DROP POLICY IF EXISTS "inventory_items_update_policy" ON public.inventory_items;
CREATE POLICY "inventory_items_update_policy" ON public.inventory_items
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('inventory.items.update') OR public.has_permission('inventory.items.archive'))
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (public.has_permission('inventory.items.update') OR public.has_permission('inventory.items.archive'))
  );

-- 3. INVENTORY_ITEM_TRACKING_POLICIES Policies
DROP POLICY IF EXISTS "tracking_policies_service_role_all" ON public.inventory_item_tracking_policies;
CREATE POLICY "tracking_policies_service_role_all" ON public.inventory_item_tracking_policies
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "tracking_policies_select_policy" ON public.inventory_item_tracking_policies;
CREATE POLICY "tracking_policies_select_policy" ON public.inventory_item_tracking_policies
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.inventory_items ii
      WHERE ii.id = inventory_item_tracking_policies.inventory_item_id
        AND ii.company_id = public.current_company_id()
    )
  );

DROP POLICY IF EXISTS "tracking_policies_modify_policy" ON public.inventory_item_tracking_policies;
CREATE POLICY "tracking_policies_modify_policy" ON public.inventory_item_tracking_policies
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.inventory_items ii
      WHERE ii.id = inventory_item_tracking_policies.inventory_item_id
        AND ii.company_id = public.current_company_id()
        AND (public.has_permission('inventory.items.create') OR public.has_permission('inventory.items.update'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.inventory_items ii
      WHERE ii.id = inventory_item_tracking_policies.inventory_item_id
        AND ii.company_id = public.current_company_id()
        AND (public.has_permission('inventory.items.create') OR public.has_permission('inventory.items.update'))
    )
  );

-- 4. INVENTORY_ITEM_WAREHOUSE_SETTINGS Policies
DROP POLICY IF EXISTS "item_warehouse_settings_service_role_all" ON public.inventory_item_warehouse_settings;
CREATE POLICY "item_warehouse_settings_service_role_all" ON public.inventory_item_warehouse_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "item_warehouse_settings_select_policy" ON public.inventory_item_warehouse_settings;
CREATE POLICY "item_warehouse_settings_select_policy" ON public.inventory_item_warehouse_settings
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "item_warehouse_settings_modify_policy" ON public.inventory_item_warehouse_settings;
CREATE POLICY "item_warehouse_settings_modify_policy" ON public.inventory_item_warehouse_settings
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
    AND public.has_permission('inventory.warehouses.assign', NULL, warehouse_id)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_warehouse_scope(warehouse_id)
    AND public.has_permission('inventory.warehouses.assign', NULL, warehouse_id)
  );

-- 5. INVENTORY_REORDER_POLICIES Policies
DROP POLICY IF EXISTS "reorder_policies_service_role_all" ON public.inventory_reorder_policies;
CREATE POLICY "reorder_policies_service_role_all" ON public.inventory_reorder_policies
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "reorder_policies_select_policy" ON public.inventory_reorder_policies;
CREATE POLICY "reorder_policies_select_policy" ON public.inventory_reorder_policies
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (warehouse_id IS NULL OR public.has_warehouse_scope(warehouse_id))
  );

DROP POLICY IF EXISTS "reorder_policies_modify_policy" ON public.inventory_reorder_policies;
CREATE POLICY "reorder_policies_modify_policy" ON public.inventory_reorder_policies
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      (warehouse_id IS NULL AND public.has_permission('inventory.items.manage_defaults'))
      OR (warehouse_id IS NOT NULL AND public.has_warehouse_scope(warehouse_id) AND public.has_permission('inventory.reorder.manage', NULL, warehouse_id))
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      (warehouse_id IS NULL AND public.has_permission('inventory.items.manage_defaults'))
      OR (warehouse_id IS NOT NULL AND public.has_warehouse_scope(warehouse_id) AND public.has_permission('inventory.reorder.manage', NULL, warehouse_id))
    )
  );

-- 6. INVENTORY_REORDER_POLICY_HISTORY Policies (Append-Only)
DROP POLICY IF EXISTS "reorder_history_service_role_all" ON public.inventory_reorder_policy_history;
CREATE POLICY "reorder_history_service_role_all" ON public.inventory_reorder_policy_history
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "reorder_history_select_policy" ON public.inventory_reorder_policy_history;
CREATE POLICY "reorder_history_select_policy" ON public.inventory_reorder_policy_history
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (warehouse_id IS NULL OR public.has_warehouse_scope(warehouse_id))
  );

DROP POLICY IF EXISTS "reorder_history_insert_policy" ON public.inventory_reorder_policy_history;
CREATE POLICY "reorder_history_insert_policy" ON public.inventory_reorder_policy_history
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
  );

-- 7. INVENTORY_ITEM_STORAGE_CONSTRAINTS Policies
DROP POLICY IF EXISTS "storage_constraints_service_role_all" ON public.inventory_item_storage_constraints;
CREATE POLICY "storage_constraints_service_role_all" ON public.inventory_item_storage_constraints
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "storage_constraints_select_policy" ON public.inventory_item_storage_constraints;
CREATE POLICY "storage_constraints_select_policy" ON public.inventory_item_storage_constraints
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (warehouse_id IS NULL OR public.has_warehouse_scope(warehouse_id))
  );

DROP POLICY IF EXISTS "storage_constraints_modify_policy" ON public.inventory_item_storage_constraints;
CREATE POLICY "storage_constraints_modify_policy" ON public.inventory_item_storage_constraints
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      (warehouse_id IS NULL AND public.has_permission('inventory.items.manage_defaults'))
      OR (warehouse_id IS NOT NULL AND public.has_warehouse_scope(warehouse_id) AND public.has_permission('inventory.storage.manage', NULL, warehouse_id))
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      (warehouse_id IS NULL AND public.has_permission('inventory.items.manage_defaults'))
      OR (warehouse_id IS NOT NULL AND public.has_warehouse_scope(warehouse_id) AND public.has_permission('inventory.storage.manage', NULL, warehouse_id))
    )
  );

-- 8. INVENTORY_BATCHES Policies
DROP POLICY IF EXISTS "inventory_batches_service_role_all" ON public.inventory_batches;
CREATE POLICY "inventory_batches_service_role_all" ON public.inventory_batches
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_batches_select_policy" ON public.inventory_batches;
CREATE POLICY "inventory_batches_select_policy" ON public.inventory_batches
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('inventory.items.view') OR public.has_permission('inventory.batches.manage'))
  );

DROP POLICY IF EXISTS "inventory_batches_modify_policy" ON public.inventory_batches;
CREATE POLICY "inventory_batches_modify_policy" ON public.inventory_batches
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.batches.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.batches.manage')
  );

-- 9. INVENTORY_SERIAL_NUMBERS Policies
DROP POLICY IF EXISTS "inventory_serials_service_role_all" ON public.inventory_serial_numbers;
CREATE POLICY "inventory_serials_service_role_all" ON public.inventory_serial_numbers
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_serials_select_policy" ON public.inventory_serial_numbers;
CREATE POLICY "inventory_serials_select_policy" ON public.inventory_serial_numbers
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('inventory.items.view') OR public.has_permission('inventory.serials.manage'))
  );

DROP POLICY IF EXISTS "inventory_serials_modify_policy" ON public.inventory_serial_numbers;
CREATE POLICY "inventory_serials_modify_policy" ON public.inventory_serial_numbers
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.serials.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.serials.manage')
  );

-- 10. INVENTORY_ITEM_DOCUMENTS Policies
DROP POLICY IF EXISTS "inventory_documents_service_role_all" ON public.inventory_item_documents;
CREATE POLICY "inventory_documents_service_role_all" ON public.inventory_item_documents
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_documents_select_policy" ON public.inventory_item_documents;
CREATE POLICY "inventory_documents_select_policy" ON public.inventory_item_documents
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('inventory.items.view') OR public.has_permission('inventory.documents.manage'))
  );

DROP POLICY IF EXISTS "inventory_documents_modify_policy" ON public.inventory_item_documents;
CREATE POLICY "inventory_documents_modify_policy" ON public.inventory_item_documents
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.documents.manage')
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.documents.manage')
  );

-- 11. INVENTORY_ITEM_AUDIT_LOGS Policies (Append-Only)
DROP POLICY IF EXISTS "inventory_audit_logs_service_role_all" ON public.inventory_item_audit_logs;
CREATE POLICY "inventory_audit_logs_service_role_all" ON public.inventory_item_audit_logs
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "inventory_audit_logs_select_policy" ON public.inventory_item_audit_logs;
CREATE POLICY "inventory_audit_logs_select_policy" ON public.inventory_item_audit_logs
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('inventory.audit.view')
  );

DROP POLICY IF EXISTS "inventory_audit_logs_insert_policy" ON public.inventory_item_audit_logs;
CREATE POLICY "inventory_audit_logs_insert_policy" ON public.inventory_item_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
  );


-- Corrective migration: allow deleting unused DRAFT channels while preserving immutable sales_channel_audit_logs
-- Historical protection remains strictly enforced for commercial transactions, terminals, price lists, listings, mappings, and approvals.

DO $$
DECLARE
  v_fk_name TEXT;
BEGIN
  SELECT c.conname INTO v_fk_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
  WHERE t.relname = 'sales_channel_audit_logs'
    AND c.contype = 'f'
    AND a.attname = 'sales_channel_id';

  IF v_fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.sales_channel_audit_logs DROP CONSTRAINT %I', v_fk_name);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.sc_prevent_channel_delete_with_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.sales_orders WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_invoices WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_returns WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.payment_transactions WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.pos_terminals WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.price_list_assignments WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_listings WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_external_mappings WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_integration_logs WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_approval_requests WHERE sales_channel_id = OLD.id LIMIT 1) THEN
    RAISE EXCEPTION 'CHANNEL_HAS_HISTORICAL_TRANSACTIONS: Sales channel % has linked history and cannot be deleted', OLD.code;
  END IF;
  RETURN OLD;
END;
$$;


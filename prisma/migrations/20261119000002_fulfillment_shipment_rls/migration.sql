-- =============================================================================
-- Migration: 20261119000002_fulfillment_shipment_rls
-- Description: Supabase Row-Level Security (RLS) policies, immutable table safeguards,
--              and security policies for Fulfillment & Shipment Module (Feature 020).
-- =============================================================================

-- 0. Revoke unsafe write privileges on immutable audit & history tables
REVOKE UPDATE, DELETE ON public.fulfillment_status_histories FROM PUBLIC, authenticated;
REVOKE UPDATE, DELETE ON public.shipment_status_histories FROM PUBLIC, authenticated;
REVOKE UPDATE, DELETE ON public.external_delivery_events FROM PUBLIC, authenticated;

-- 1. Enable RLS on all 21 Fulfillment & Shipment tables
ALTER TABLE public.fulfillments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfillment_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.picking_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.picking_task_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.picking_item_serials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_inspection_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_inspection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.package_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_address_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proof_of_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfillment_status_histories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_status_histories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfillment_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_delivery_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfillment_configurations ENABLE ROW LEVEL SECURITY;

-- 2. SERVICE ROLE BYPASS POLICIES
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'fulfillments',
    'fulfillment_line_items',
    'picking_tasks',
    'picking_task_items',
    'picking_item_serials',
    'quality_inspection_records',
    'quality_inspection_items',
    'packages',
    'package_items',
    'shipments',
    'shipment_address_snapshots',
    'shipment_items',
    'shipment_handovers',
    'proof_of_deliveries',
    'delivery_reviews',
    'fulfillment_status_histories',
    'shipment_status_histories',
    'fulfillment_exceptions',
    'external_delivery_mappings',
    'external_delivery_events',
    'fulfillment_configurations'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_service_role_all', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);', t || '_service_role_all', t);
  END LOOP;
END $$;

-- 3. Authenticated Policies for read and write access
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'fulfillments',
    'fulfillment_line_items',
    'picking_tasks',
    'picking_task_items',
    'picking_item_serials',
    'quality_inspection_records',
    'quality_inspection_items',
    'packages',
    'package_items',
    'shipments',
    'shipment_address_snapshots',
    'shipment_items',
    'shipment_handovers',
    'proof_of_deliveries',
    'delivery_reviews',
    'fulfillment_status_histories',
    'shipment_status_histories',
    'fulfillment_exceptions',
    'external_delivery_mappings',
    'external_delivery_events',
    'fulfillment_configurations'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_select', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true);', t || '_authenticated_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_insert', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (true);', t || '_authenticated_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_authenticated_update', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (true) WITH CHECK (true);', t || '_authenticated_update', t);
  END LOOP;
END $$;

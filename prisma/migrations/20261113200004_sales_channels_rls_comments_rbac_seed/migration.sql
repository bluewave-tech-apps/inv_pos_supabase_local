-- =============================================================================
-- Feature 015: Sales Channels Management Module - Migration 4 (T012)
-- Database table/column comments, Supabase RLS policies (read-only authenticated,
-- USING(FALSE) on integration secrets, immutable audit logs), and
-- RBAC module/40-permission/12-screen/13-role SQL seeds.
-- =============================================================================

-- 1. Database Table & Key Column Documentation Comments
COMMENT ON TABLE public.sales_channel_types IS 'Extensible catalog of channel classifications (POS, E_COMMERCE, MOBILE_APP, MARKETPLACE, B2B, etc.) per company.';
COMMENT ON COLUMN public.sales_channel_types.is_system IS 'When TRUE, row cannot be modified or deleted via application or SQL.';
COMMENT ON COLUMN public.sales_channel_types.promotion_channel_map IS 'Maps extensible channel types cleanly onto PromotionChannelType evaluation scopes.';

COMMENT ON TABLE public.sales_channels IS 'Authoritative Sales Channel master record unifying internal ERP and external marketplace channels.';
COMMENT ON COLUMN public.sales_channels.code IS 'Uppercase unique channel code within company_id.';

COMMENT ON TABLE public.sales_channel_settings IS 'Canonical 1:1 commercial checkout and return rules per sales channel.';
COMMENT ON TABLE public.sales_channel_order_settings IS 'Canonical 1:1 order reservation, confirmation, cancellation, and shipment trigger stage settings per channel.';
COMMENT ON COLUMN public.sales_channel_order_settings.shipment_trigger_stage IS 'Stage when non-PII EventOutbox shipment readiness event is emitted.';

COMMENT ON TABLE public.sales_channel_listings IS 'Catalog publish bridge associating centralized active Products and Variants to channels without duplicating catalog records.';
COMMENT ON TABLE public.sales_channel_fulfillment_locations IS 'N:M authorized Branch & Warehouse fulfillment links with priority and single active default constraint.';
COMMENT ON TABLE public.sales_channel_inventory_policies IS 'Channel stock calculation policy over central StockBalance. allow_negative_stock is unconditionally FALSE.';
COMMENT ON TABLE public.sales_channel_inventory_allocations IS 'Optional per-channel, per-warehouse, per-variant soft allocation ceilings capped by central Available.';
COMMENT ON TABLE public.payment_methods IS 'Canonical company payment methods catalog mapped 1:1 to PaymentMethod enum values.';
COMMENT ON TABLE public.sales_channel_payment_methods IS 'Authorized tender methods enabled for a specific sales channel.';
COMMENT ON TABLE public.sales_channel_integrations IS 'Non-secret external marketplace integration configurations, connection health, and sync state.';
COMMENT ON TABLE public.sales_channel_integration_secrets IS 'AES-256-GCM encrypted credentials vault with zero client/authenticated RLS access.';
COMMENT ON COLUMN public.sales_channel_integration_secrets.encrypted_payload IS 'Format: v<keyVersion>:<12B random CSPRNG IV base64>:<16B AEAD authTag base64>:<ciphertext base64>.';
COMMENT ON TABLE public.sales_channel_external_mappings IS '1:1 bidirectional external SKU/product/order ID mappings enforcing webhook order idempotency.';
COMMENT ON TABLE public.sales_channel_integration_logs IS 'Sanitized integration sync execution and error retry logs.';
COMMENT ON TABLE public.sales_channel_approval_requests IS 'Pending dual-control approval queue decoupled from ApprovalPolicy with strict SoD enforcement.';
COMMENT ON TABLE public.sales_channel_audit_logs IS 'Append-only redacted audit trail protected by RLS and BEFORE UPDATE OR DELETE immutability trigger.';
COMMENT ON TABLE public.customer_addresses IS 'Omnichannel customer address book linking centralized Customer master to reusable Address records.';

-- 2. Enable RLS on all 17 new tables
ALTER TABLE public.sales_channel_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_order_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_fulfillment_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_inventory_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_inventory_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_integration_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_external_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_integration_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_channel_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

-- 3. Service role policies (full bypass on operational tables, append-only SELECT/INSERT on audit logs)
DO $$
DECLARE
  v_tbl TEXT;
  v_full_tables TEXT[] := ARRAY[
    'sales_channel_types',
    'sales_channels',
    'sales_channel_settings',
    'sales_channel_order_settings',
    'sales_channel_listings',
    'sales_channel_fulfillment_locations',
    'sales_channel_inventory_policies',
    'sales_channel_inventory_allocations',
    'payment_methods',
    'sales_channel_payment_methods',
    'sales_channel_integrations',
    'sales_channel_integration_secrets',
    'sales_channel_external_mappings',
    'sales_channel_integration_logs',
    'sales_channel_approval_requests',
    'customer_addresses'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_full_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "service_role_full_%s" ON public.%I;', v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY "service_role_full_%s" ON public.%I FOR ALL TO service_role USING (TRUE) WITH CHECK (TRUE);',
      v_tbl,
      v_tbl
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS "service_role_select_sales_channel_audit_logs" ON public.sales_channel_audit_logs;
CREATE POLICY "service_role_select_sales_channel_audit_logs"
  ON public.sales_channel_audit_logs FOR SELECT TO service_role
  USING (TRUE);

DROP POLICY IF EXISTS "service_role_insert_sales_channel_audit_logs" ON public.sales_channel_audit_logs;
CREATE POLICY "service_role_insert_sales_channel_audit_logs"
  ON public.sales_channel_audit_logs FOR INSERT TO service_role
  WITH CHECK (TRUE);

-- 4. Authenticated role policies: STRICT READ-ONLY (FOR SELECT ONLY; ZERO authenticated write policies)
DROP POLICY IF EXISTS "auth_select_sales_channel_types" ON public.sales_channel_types;
CREATE POLICY "auth_select_sales_channel_types"
  ON public.sales_channel_types FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('sales_channels.view', NULL, NULL) OR public.has_permission('sales_channels.settings.view', NULL, NULL))
  );

DROP POLICY IF EXISTS "auth_select_sales_channels" ON public.sales_channels;
CREATE POLICY "auth_select_sales_channels"
  ON public.sales_channels FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_settings" ON public.sales_channel_settings;
CREATE POLICY "auth_select_sales_channel_settings"
  ON public.sales_channel_settings FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.settings.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_order_settings" ON public.sales_channel_order_settings;
CREATE POLICY "auth_select_sales_channel_order_settings"
  ON public.sales_channel_order_settings FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.settings.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_listings" ON public.sales_channel_listings;
CREATE POLICY "auth_select_sales_channel_listings"
  ON public.sales_channel_listings FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.listings.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_fulfillment_locations" ON public.sales_channel_fulfillment_locations;
CREATE POLICY "auth_select_sales_channel_fulfillment_locations"
  ON public.sales_channel_fulfillment_locations FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('sales_channels.fulfillment.view', branch_id, warehouse_id)
    AND public.has_branch_scope(branch_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "auth_select_sales_channel_inventory_policies" ON public.sales_channel_inventory_policies;
CREATE POLICY "auth_select_sales_channel_inventory_policies"
  ON public.sales_channel_inventory_policies FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.inventory.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_inventory_allocations" ON public.sales_channel_inventory_allocations;
CREATE POLICY "auth_select_sales_channel_inventory_allocations"
  ON public.sales_channel_inventory_allocations FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('sales_channels.inventory.allocations.view', NULL, warehouse_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS "auth_select_payment_methods" ON public.payment_methods;
CREATE POLICY "auth_select_payment_methods"
  ON public.payment_methods FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (public.has_permission('sales_channels.payments.view', NULL, NULL) OR public.has_permission('sales_channels.view', NULL, NULL))
  );

DROP POLICY IF EXISTS "auth_select_sales_channel_payment_methods" ON public.sales_channel_payment_methods;
CREATE POLICY "auth_select_sales_channel_payment_methods"
  ON public.sales_channel_payment_methods FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.payments.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_integrations" ON public.sales_channel_integrations;
CREATE POLICY "auth_select_sales_channel_integrations"
  ON public.sales_channel_integrations FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.integrations.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_deny_sales_channel_integration_secrets" ON public.sales_channel_integration_secrets;
CREATE POLICY "auth_deny_sales_channel_integration_secrets"
  ON public.sales_channel_integration_secrets FOR SELECT TO authenticated
  USING (FALSE);

DROP POLICY IF EXISTS "auth_select_sales_channel_external_mappings" ON public.sales_channel_external_mappings;
CREATE POLICY "auth_select_sales_channel_external_mappings"
  ON public.sales_channel_external_mappings FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('sales_channels.integrations.view', NULL, NULL)
      OR public.has_permission('sales_channels.orders.view', NULL, NULL)
    )
  );

DROP POLICY IF EXISTS "auth_select_sales_channel_integration_logs" ON public.sales_channel_integration_logs;
CREATE POLICY "auth_select_sales_channel_integration_logs"
  ON public.sales_channel_integration_logs FOR SELECT TO authenticated
  USING (company_id = public.current_company_id() AND public.has_permission('sales_channels.integrations.logs.view', NULL, NULL));

DROP POLICY IF EXISTS "auth_select_sales_channel_approval_requests" ON public.sales_channel_approval_requests;
CREATE POLICY "auth_select_sales_channel_approval_requests"
  ON public.sales_channel_approval_requests FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('sales_channels.view', branch_id, warehouse_id)
    AND (branch_id IS NULL OR public.has_branch_scope(branch_id))
    AND (warehouse_id IS NULL OR public.has_warehouse_scope(warehouse_id))
    AND (
      requested_by_employee_id = public.current_employee_id()
      OR EXISTS (
        SELECT 1 FROM public.approval_policies ap
        WHERE ap.id = approval_policy_id
          AND ap.is_active = TRUE
          AND public.has_permission(ap.required_permission_key, branch_id, warehouse_id)
      )
    )
  );

DROP POLICY IF EXISTS "auth_select_sales_channel_audit_logs" ON public.sales_channel_audit_logs;
CREATE POLICY "auth_select_sales_channel_audit_logs"
  ON public.sales_channel_audit_logs FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('sales_channels.audit_logs.view', branch_id, warehouse_id)
    AND (branch_id IS NULL OR public.has_branch_scope(branch_id))
    AND (warehouse_id IS NULL OR public.has_warehouse_scope(warehouse_id))
  );

DROP POLICY IF EXISTS "auth_select_customer_addresses" ON public.customer_addresses;
CREATE POLICY "auth_select_customer_addresses"
  ON public.customer_addresses FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.customer.view', NULL, NULL)
      OR public.has_permission('sales_channels.orders.view', NULL, NULL)
    )
  );

-- 5. Seed RBAC Module, 40 Permissions, 12 Screens, and 13 Role Mappings (idempotent)
INSERT INTO public.modules (key, name, description, icon, route_prefix, display_order, is_active, is_nav_visible)
VALUES (
  'sales_channels',
  'Sales Channels Management',
  'Omnichannel orchestration across POS, E-Commerce, Mobile, B2B, and External Marketplaces',
  'Store',
  '/sales-channels',
  47,
  TRUE,
  TRUE
)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  route_prefix = EXCLUDED.route_prefix,
  display_order = EXCLUDED.display_order,
  is_active = TRUE,
  is_nav_visible = TRUE;

DO $$
DECLARE
  v_mod_id SMALLINT;
BEGIN
  SELECT id INTO v_mod_id FROM public.modules WHERE key = 'sales_channels';

  -- All 40 canonical sales_channels.* permissions
  INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
  VALUES
    -- General (6)
    (gen_random_uuid(), 'sales_channels.view', v_mod_id, 'channel', 'view', 'View Sales Channels', 'View sales channels list, overview, and configuration summaries', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.create', v_mod_id, 'channel', 'create', 'Create Sales Channel', 'Create new sales channels and initialize defaults', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.update', v_mod_id, 'channel', 'update', 'Update Sales Channel', 'Edit sales channel identity, currency, and description', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.activate', v_mod_id, 'channel', 'activate', 'Activate Sales Channel', 'Activate sales channels for commercial operations (approval-policy aware)', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'sales_channels.deactivate', v_mod_id, 'channel', 'deactivate', 'Deactivate / Suspend Sales Channel', 'Deactivate or suspend sales channels', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'sales_channels.delete', v_mod_id, 'channel', 'delete', 'Delete Unused Sales Channel', 'Delete unused draft channels with zero historical references', 'CRITICAL', TRUE),

    -- Settings & Channel Types (3)
    (gen_random_uuid(), 'sales_channels.settings.view', v_mod_id, 'settings', 'view', 'View Channel Settings & Types', 'Inspect channel commercial settings, order rules, and channel types', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.settings.create', v_mod_id, 'settings', 'create', 'Create Channel Settings', 'Initialize channel settings and order workflow configurations', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.settings.update', v_mod_id, 'settings', 'update', 'Update Channel Settings & Types', 'Update channel settings, order rules, custom channel types, and payment catalog metadata', 'CRITICAL', TRUE),

    -- Listings (6)
    (gen_random_uuid(), 'sales_channels.listings.view', v_mod_id, 'listings', 'view', 'View Channel Listings', 'Inspect published, draft, and suspended products and variants per channel', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.listings.create', v_mod_id, 'listings', 'create', 'Create Channel Listing', 'Add centralized products or variants to a sales channel', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.listings.update', v_mod_id, 'listings', 'update', 'Update Channel Listing', 'Edit channel display name, description override, and external SKU metadata', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.listings.publish', v_mod_id, 'listings', 'publish', 'Publish Channel Listing', 'Publish active products and variants onto a sales channel', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.listings.unpublish', v_mod_id, 'listings', 'unpublish', 'Unpublish / Suspend Channel Listing', 'Remove or suspend items from channel storefront availability', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.listings.bulk_publish', v_mod_id, 'listings', 'bulk_publish', 'Bulk Publish / Unpublish Listings', 'Execute bulk channel listing operations up to 500 items', 'CRITICAL', TRUE),

    -- Pricing (4)
    (gen_random_uuid(), 'sales_channels.pricing.view', v_mod_id, 'pricing', 'view', 'View Channel Price Lists', 'Inspect assigned price lists and channel pricing priorities', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.pricing.manage', v_mod_id, 'pricing', 'manage', 'Manage Channel Price Lists', 'Update price list priorities, effective windows, and default flags', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.pricing.assign', v_mod_id, 'pricing', 'assign', 'Assign Price List to Channel', 'Attach currency-compatible price lists to a sales channel', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.pricing.remove', v_mod_id, 'pricing', 'remove', 'Remove Channel Price List', 'Deactivate or remove price list assignments from a channel', 'CRITICAL', TRUE),

    -- Inventory (4)
    (gen_random_uuid(), 'sales_channels.inventory.view', v_mod_id, 'inventory', 'view', 'View Channel Inventory Policy & Availability', 'Inspect channel safety stock, buffers, and live sellable quantities', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.inventory.manage', v_mod_id, 'inventory', 'manage', 'Manage Channel Inventory Policy', 'Update channel stock pooling mode, safety stock, buffer, and caps', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'sales_channels.inventory.allocations.view', v_mod_id, 'inventory_allocations', 'view', 'View Channel Stock Allocations', 'Inspect soft-allocated quantities across warehouses', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.inventory.allocations.manage', v_mod_id, 'inventory_allocations', 'manage', 'Manage Channel Stock Allocations', 'Configure soft allocations and overrides within central stock limits', 'CRITICAL', TRUE),

    -- Fulfillment (3)
    (gen_random_uuid(), 'sales_channels.fulfillment.view', v_mod_id, 'fulfillment', 'view', 'View Channel Fulfillment Locations', 'Inspect linked branches, warehouses, priorities, and defaults', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.fulfillment.manage', v_mod_id, 'fulfillment', 'manage', 'Manage Channel Fulfillment Rules', 'Update fulfillment priorities, active flags, and default warehouses', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.fulfillment.assign_warehouse', v_mod_id, 'fulfillment', 'assign_warehouse', 'Assign Warehouse to Channel', 'Link authorized branch or central warehouses to a sales channel', 'CRITICAL', TRUE),

    -- Payments (2)
    (gen_random_uuid(), 'sales_channels.payments.view', v_mod_id, 'payments', 'view', 'View Channel Payment Methods', 'Inspect canonical payment methods enabled for each channel', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.payments.manage', v_mod_id, 'payments', 'manage', 'Manage Channel Payment Methods', 'Enable, disable, and prioritize payment methods per channel', 'CRITICAL', TRUE),

    -- Integrations & Order Import (9)
    (gen_random_uuid(), 'sales_channels.integrations.view', v_mod_id, 'integrations', 'view', 'View External Integrations & Mappings', 'Inspect masked marketplace connector status, settings, and external ID mappings', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.integrations.create', v_mod_id, 'integrations', 'create', 'Create External Integration', 'Configure marketplace connectors and encrypted API credentials', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'sales_channels.integrations.update', v_mod_id, 'integrations', 'update', 'Update External Integration & Mappings', 'Rotate credentials, edit connector settings, and map external SKUs', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'sales_channels.integrations.delete', v_mod_id, 'integrations', 'delete', 'Delete External Integration', 'Disconnect and delete integration connectors and encrypted secrets', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'sales_channels.integrations.test', v_mod_id, 'integrations', 'test', 'Test External Integration Connection', 'Run credentialed connectivity health checks', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.integrations.sync', v_mod_id, 'integrations', 'sync', 'Trigger Integration Sync', 'Dispatch manual catalog, price, or inventory push sync jobs', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.integrations.logs.view', v_mod_id, 'integrations_logs', 'view', 'View Integration Sync Logs', 'Inspect redacted sync execution history and failure details', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.orders.view', v_mod_id, 'orders', 'view', 'View Channel Orders Summary', 'View attributed orders, invoices, returns, and fulfillment readiness by channel', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.orders.import', v_mod_id, 'orders', 'import', 'Import / Retry External Orders', 'Manually import or retry external marketplace orders into centralized Sales Orders', 'SENSITIVE', TRUE),

    -- Reports & Audit (3)
    (gen_random_uuid(), 'sales_channels.reports.view', v_mod_id, 'reports', 'view', 'View Channel Reports & Analytics', 'View cross-channel revenue, AOV, return rate, and scoped location breakdowns', 'STANDARD', TRUE),
    (gen_random_uuid(), 'sales_channels.reports.export', v_mod_id, 'reports', 'export', 'Export Channel Reports', 'Export omnichannel analytical reports in CSV, Excel, or PDF', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'sales_channels.audit_logs.view', v_mod_id, 'audit_logs', 'view', 'View Channel Audit Trail', 'Inspect immutable secret-redacted sales channel audit logs', 'SENSITIVE', TRUE)
  ON CONFLICT (key) DO UPDATE SET
    module_id = EXCLUDED.module_id,
    resource = EXCLUDED.resource,
    action = EXCLUDED.action,
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    sensitivity = EXCLUDED.sensitivity,
    is_active = TRUE;

  -- Register 12 Sales Channels UI Screens
  INSERT INTO public.screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
  VALUES
    (v_mod_id, 'sales_channels.dashboard', 'Sales Channels Overview', 'Executive dashboard, KPIs, and filterable omnichannel directory', '/sales-channels', 'sales_channels.view', 610, TRUE, TRUE),
    (v_mod_id, 'sales_channels.create', 'Create Sales Channel', 'Multi-step wizard to register a new sales channel', '/sales-channels/create', 'sales_channels.create', 612, TRUE, FALSE),
    (v_mod_id, 'sales_channels.edit', 'Edit Sales Channel', 'Modify sales channel identity, currency, and classification', '/sales-channels/$channelId/edit', 'sales_channels.update', 614, TRUE, FALSE),
    (v_mod_id, 'sales_channels.detail', 'Channel Command Hub', '10-tab operational detail workspace for a sales channel', '/sales-channels/$channelId', 'sales_channels.view', 616, TRUE, FALSE),
    (v_mod_id, 'sales_channels.listings', 'Channel Product Listings', 'Manage product and variant listings, overrides, and bulk publish operations', '/sales-channels/$channelId/listings', 'sales_channels.listings.view', 618, TRUE, FALSE),
    (v_mod_id, 'sales_channels.pricing', 'Channel Pricing', 'Manage assigned currency-compatible price lists and priorities', '/sales-channels/$channelId/pricing', 'sales_channels.pricing.view', 620, TRUE, FALSE),
    (v_mod_id, 'sales_channels.inventory', 'Channel Inventory Policies', 'Configure pooling, safety stock, buffers, and soft allocations', '/sales-channels/$channelId/inventory', 'sales_channels.inventory.view', 622, TRUE, FALSE),
    (v_mod_id, 'sales_channels.fulfillment', 'Channel Fulfillment Locations', 'Manage authorized branches, warehouses, priorities, and defaults', '/sales-channels/$channelId/fulfillment', 'sales_channels.fulfillment.view', 624, TRUE, FALSE),
    (v_mod_id, 'sales_channels.payments', 'Channel Payment Methods', 'Toggle and prioritize canonical tender options per channel', '/sales-channels/$channelId/payments', 'sales_channels.payments.view', 626, TRUE, FALSE),
    (v_mod_id, 'sales_channels.integrations', 'External Integrations & Mappings', 'Manage masked credentials, connectivity tests, sync jobs, logs, and external mappings', '/sales-channels/$channelId/integrations', 'sales_channels.integrations.view', 628, TRUE, FALSE),
    (v_mod_id, 'sales_channels.reports', 'Omnichannel Sales Reports', 'Cross-channel performance, AOV, return rates, and scoped exports', '/sales-channels/reports', 'sales_channels.reports.view', 630, TRUE, TRUE),
    (v_mod_id, 'sales_channels.audit_logs', 'Channel Audit Trail & Approvals', 'Immutable actor/entity diff explorer and dual-control approvals log', '/sales-channels/audit-logs', 'sales_channels.audit_logs.view', 632, TRUE, TRUE)
  ON CONFLICT (key) DO UPDATE SET
    module_id = EXCLUDED.module_id,
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    route_path = EXCLUDED.route_path,
    required_permission_key = EXCLUDED.required_permission_key,
    display_order = EXCLUDED.display_order,
    is_active = TRUE,
    is_nav_visible = EXCLUDED.is_nav_visible;

  -- Upsert 6 new business role templates (leaving existing roles untouched)
  INSERT INTO public.roles (id, key, name, description, role_type, is_system_protected, is_active)
  VALUES
    (gen_random_uuid(), 'company_admin', 'Company Administrator', 'Full company-wide administrative authority across all sales channels and configurations', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'channel_manager', 'Channel Manager', 'Head of omnichannel operations overseeing channels, settings, listings, pricing, inventory, fulfillment, payments, and sync', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'product_manager', 'Channel Product Manager', 'Merchandising and catalog publishing specialist per channel', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'pricing_manager', 'Channel Pricing Manager', 'Commercial pricing lead governing channel price lists and priorities', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'warehouse_manager', 'Channel Warehouse Manager', 'Branch/warehouse-scoped lead governing channel fulfillment locations and soft allocations', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'integration_manager', 'Integration Manager', 'External marketplace connector, API vault, sync, mapping, and order-import specialist', 'BUSINESS', FALSE, TRUE)
  ON CONFLICT (key) DO NOTHING;

  -- 1 & 2. super_admin, system_owner, company_admin: all 40 sales_channels.* permissions
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.module_id = v_mod_id
  WHERE r.key IN ('super_admin', 'system_owner', 'company_admin')
  ON CONFLICT DO NOTHING;

  -- 3. channel_manager (all operational/commercial channel permissions; excludes deleting active integrations)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.module_id = v_mod_id
  WHERE r.key = 'channel_manager'
    AND p.key <> 'sales_channels.integrations.delete'
  ON CONFLICT DO NOTHING;

  -- 4. product_manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.listings.view',
    'sales_channels.listings.create',
    'sales_channels.listings.update',
    'sales_channels.listings.publish',
    'sales_channels.listings.unpublish',
    'sales_channels.listings.bulk_publish'
  ])
  WHERE r.key = 'product_manager'
  ON CONFLICT DO NOTHING;

  -- 5. pricing_manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.pricing.view',
    'sales_channels.pricing.manage',
    'sales_channels.pricing.assign',
    'sales_channels.pricing.remove',
    'sales_channels.reports.view'
  ])
  WHERE r.key = 'pricing_manager'
  ON CONFLICT DO NOTHING;

  -- 6. warehouse_manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.fulfillment.view',
    'sales_channels.fulfillment.manage',
    'sales_channels.fulfillment.assign_warehouse',
    'sales_channels.inventory.view',
    'sales_channels.inventory.allocations.view',
    'sales_channels.inventory.allocations.manage',
    'sales_channels.orders.view',
    'sales_channels.reports.view'
  ])
  WHERE r.key = 'warehouse_manager'
  ON CONFLICT DO NOTHING;

  -- 7. integration_manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.listings.view',
    'sales_channels.integrations.view',
    'sales_channels.integrations.create',
    'sales_channels.integrations.update',
    'sales_channels.integrations.delete',
    'sales_channels.integrations.test',
    'sales_channels.integrations.sync',
    'sales_channels.integrations.logs.view',
    'sales_channels.orders.view',
    'sales_channels.orders.import',
    'sales_channels.audit_logs.view'
  ])
  WHERE r.key = 'integration_manager'
  ON CONFLICT DO NOTHING;

  -- 8. sales_manager (existing)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.settings.view',
    'sales_channels.listings.view',
    'sales_channels.listings.publish',
    'sales_channels.listings.unpublish',
    'sales_channels.pricing.view',
    'sales_channels.orders.view',
    'sales_channels.orders.import',
    'sales_channels.reports.view',
    'sales_channels.reports.export'
  ])
  WHERE r.key = 'sales_manager'
  ON CONFLICT DO NOTHING;

  -- 9. branch_manager (existing)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.fulfillment.view',
    'sales_channels.fulfillment.assign_warehouse',
    'sales_channels.inventory.view',
    'sales_channels.inventory.allocations.view',
    'sales_channels.orders.view',
    'sales_channels.reports.view'
  ])
  WHERE r.key = 'branch_manager'
  ON CONFLICT DO NOTHING;

  -- 10. inventory_manager (existing)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.inventory.view',
    'sales_channels.inventory.manage',
    'sales_channels.inventory.allocations.view',
    'sales_channels.inventory.allocations.manage',
    'sales_channels.fulfillment.view'
  ])
  WHERE r.key = 'inventory_manager'
  ON CONFLICT DO NOTHING;

  -- 11. pos_supervisor (existing)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.orders.view'
  ])
  WHERE r.key = 'pos_supervisor'
  ON CONFLICT DO NOTHING;

  -- 12. auditor (existing - strictly read-only, zero export & zero credential access)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'sales_channels.view',
    'sales_channels.settings.view',
    'sales_channels.reports.view',
    'sales_channels.audit_logs.view',
    'sales_channels.integrations.logs.view'
  ])
  WHERE r.key = 'auditor'
  ON CONFLICT DO NOTHING;

  -- 13. cashier: explicit ZERO sales_channels permissions
END $$;


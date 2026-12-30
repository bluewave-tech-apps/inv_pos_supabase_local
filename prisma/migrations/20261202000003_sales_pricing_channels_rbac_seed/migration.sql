-- =============================================================================
-- Migration: 20261202000003_sales_pricing_channels_rbac_seed
-- Feature: 022-sales-pricing-channels
-- Description: Idempotently upsert all 34 new Feature 022 RBAC permissions and
--              apply conservative non-destructive baseline role_permissions grants.
-- =============================================================================

-- 1. Idempotently insert/update Feature 022 permissions
WITH perm_seed (key, module_key, resource, action, display_name, description, sensitivity) AS (
  VALUES
    ('sales.settings.update', 'sales', 'settings', 'update', 'Update Sales Settings', 'Update Sales Settings configuration across permitted tabs', 'CRITICAL'),
    ('sales.settings.general.manage', 'sales', 'settings.general', 'manage', 'Manage General Sales Settings', 'Manage general sales, pricing recalculation, and commercial defaults', 'SENSITIVE'),
    ('sales.settings.channels.view', 'sales', 'settings.channels', 'view', 'View Sales Channel Settings', 'View sales channel assignments and policies in Sales Settings', 'STANDARD'),
    ('sales.settings.channels.manage', 'sales', 'settings.channels', 'manage', 'Manage Sales Channel Settings', 'Manage channel eligibility and settings in Sales Settings', 'SENSITIVE'),
    ('sales.settings.default_channel.manage', 'sales', 'settings.default_channel', 'manage', 'Manage Default Sales Channels', 'Configure company, role, and user default sales channels', 'SENSITIVE'),
    ('sales.settings.pricing.manage', 'sales', 'settings.pricing', 'manage', 'Manage Pricing Engine Settings', 'Manage centralized pricing engine configuration', 'CRITICAL'),
    ('sales.settings.override_limits.manage', 'sales', 'settings.override_limits', 'manage', 'Manage Price Override Policies', 'Configure multi-scope price override limits and hard caps', 'CRITICAL'),
    ('sales.settings.minimum_price.manage', 'sales', 'settings.minimum_price', 'manage', 'Manage Minimum Price Policies', 'Configure minimum selling price enforcement and promotion floor policies', 'CRITICAL'),
    ('sales.settings.customer_pricing.manage', 'sales', 'settings.customer_pricing', 'manage', 'Manage Customer Pricing Settings', 'Configure customer-specific pricing behavior and approval rules', 'SENSITIVE'),
    ('sales.settings.promotions.manage', 'sales', 'settings.promotions', 'manage', 'Manage Promotion Pricing Settings', 'Configure promotion channel and minimum-price interaction settings', 'SENSITIVE'),
    ('sales.settings.approvals.manage', 'sales', 'settings.approvals', 'manage', 'Manage Pricing Approval Rules', 'Configure pricing override and minimum-price exception approval rules', 'CRITICAL'),
    ('sales.channels.assign_users', 'sales_channels', 'channels', 'assign_users', 'Assign User Sales Channels', 'Assign default and allowed sales channels to users', 'SENSITIVE'),
    ('sales.channels.assign_roles', 'sales_channels', 'channels', 'assign_roles', 'Assign Role Sales Channels', 'Assign default and allowed sales channels and priority to roles', 'SENSITIVE'),
    ('sales.pricing.view', 'price_lists', 'pricing', 'view', 'View Pricing Rules', 'View pricing rules, effective limits, and resolved price sources', 'STANDARD'),
    ('sales.pricing.resolve', 'price_lists', 'pricing', 'resolve', 'Resolve Centralized Pricing', 'Execute centralized pricing engine resolution and previews', 'STANDARD'),
    ('sales.pricing.customer_specific.view', 'price_lists', 'customer_specific', 'view', 'View Customer Pricing Rules', 'View customer-specific and customer-group negotiated pricing rules', 'STANDARD'),
    ('sales.pricing.customer_specific.create', 'price_lists', 'customer_specific', 'create', 'Create Customer Pricing Rules', 'Create customer-specific and customer-group pricing rules', 'ELEVATED'),
    ('sales.pricing.customer_specific.update', 'price_lists', 'customer_specific', 'update', 'Update Customer Pricing Rules', 'Modify customer-specific and customer-group pricing rules', 'ELEVATED'),
    ('sales.pricing.customer_specific.delete', 'price_lists', 'customer_specific', 'delete', 'Deactivate Customer Pricing Rules', 'Deactivate or remove customer-specific pricing rules', 'SENSITIVE'),
    ('sales.pricing.override', 'sales', 'pricing', 'override', 'Apply Manual Price Override', 'Apply manual unit price override within authorized policy limits', 'SENSITIVE'),
    ('sales.pricing.override_request', 'sales', 'pricing', 'override_request', 'Request Price Override Approval', 'Submit line-bound price override approval requests above policy limits', 'STANDARD'),
    ('sales.pricing.override_approve', 'sales', 'pricing', 'override_approve', 'Approve Price Override Requests', 'Approve pending line-bound manual price override requests', 'CRITICAL'),
    ('sales.pricing.override_reject', 'sales', 'pricing', 'override_reject', 'Reject Price Override Requests', 'Reject pending manual price override requests', 'SENSITIVE'),
    ('sales.pricing.minimum_price.view', 'price_lists', 'minimum_price', 'view', 'View Minimum Selling Prices', 'View product, variant, and channel minimum selling price floors', 'STANDARD'),
    ('sales.pricing.minimum_price.manage', 'price_lists', 'minimum_price', 'manage', 'Manage Minimum Selling Prices', 'Create and update product, variant, and channel minimum selling prices', 'CRITICAL'),
    ('sales.pricing.minimum_price.override', 'sales', 'minimum_price', 'override', 'Approve Minimum Price Exceptions', 'Approve or authorize below-minimum selling price exceptions', 'CRITICAL'),
    ('sales.pricing.audit.view', 'sales', 'pricing_audit', 'view', 'View Price Change Audit Log', 'View immutable price change and approval audit history', 'SENSITIVE'),
    ('sales.pricing.audit.export', 'sales', 'pricing_audit', 'export', 'Export Price Change Audit Log', 'Export immutable price change audit history to CSV or Excel', 'CRITICAL'),
    ('sales.promotions.channels.view', 'promotions', 'channels', 'view', 'View Promotion Channel Eligibility', 'View allowed and excluded sales channels on promotions', 'STANDARD'),
    ('sales.promotions.channels.manage', 'promotions', 'channels', 'manage', 'Manage Promotion Channel Eligibility', 'Configure allowed and excluded sales channels on promotions', 'ELEVATED'),
    ('users.sales_channel.manage', 'security', 'users.sales_channel', 'manage', 'Manage User Sales Channels', 'Manage user-level default and allowed sales channels', 'SENSITIVE'),
    ('roles.sales_channel.manage', 'security', 'roles.sales_channel', 'manage', 'Manage Role Sales Channels', 'Manage role-level default sales channel, priority, and allowed channels', 'SENSITIVE'),
    ('users.pricing_policy.manage', 'security', 'users.pricing_policy', 'manage', 'Manage User Pricing Override Limits', 'Manage user-level price override limit policies', 'CRITICAL'),
    ('roles.pricing_policy.manage', 'security', 'roles.pricing_policy', 'manage', 'Manage Role Pricing Override Limits', 'Manage role-level price override limit policies', 'CRITICAL')
)
INSERT INTO public.permissions (
  id, key, module_id, resource, action, display_name, description, sensitivity, is_active
)
SELECT
  gen_random_uuid(),
  p.key,
  m.id,
  p.resource,
  p.action,
  p.display_name,
  p.description,
  p.sensitivity,
  TRUE
FROM perm_seed p
JOIN public.modules m ON m.key = p.module_key
ON CONFLICT (key) DO UPDATE SET
  module_id = EXCLUDED.module_id,
  resource = EXCLUDED.resource,
  action = EXCLUDED.action,
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  sensitivity = EXCLUDED.sensitivity,
  is_active = TRUE;

-- 2. Non-destructive baseline role_permissions grants (ON CONFLICT DO NOTHING)
WITH feature_022_keys (perm_key) AS (
  VALUES
    ('sales.settings.update'),
    ('sales.settings.general.manage'),
    ('sales.settings.channels.view'),
    ('sales.settings.channels.manage'),
    ('sales.settings.default_channel.manage'),
    ('sales.settings.pricing.manage'),
    ('sales.settings.override_limits.manage'),
    ('sales.settings.minimum_price.manage'),
    ('sales.settings.customer_pricing.manage'),
    ('sales.settings.promotions.manage'),
    ('sales.settings.approvals.manage'),
    ('sales.channels.assign_users'),
    ('sales.channels.assign_roles'),
    ('sales.pricing.view'),
    ('sales.pricing.resolve'),
    ('sales.pricing.customer_specific.view'),
    ('sales.pricing.customer_specific.create'),
    ('sales.pricing.customer_specific.update'),
    ('sales.pricing.customer_specific.delete'),
    ('sales.pricing.override'),
    ('sales.pricing.override_request'),
    ('sales.pricing.override_approve'),
    ('sales.pricing.override_reject'),
    ('sales.pricing.minimum_price.view'),
    ('sales.pricing.minimum_price.manage'),
    ('sales.pricing.minimum_price.override'),
    ('sales.pricing.audit.view'),
    ('sales.pricing.audit.export'),
    ('sales.promotions.channels.view'),
    ('sales.promotions.channels.manage'),
    ('users.sales_channel.manage'),
    ('roles.sales_channel.manage'),
    ('users.pricing_policy.manage'),
    ('roles.pricing_policy.manage')
),
role_perm_map (role_key, perm_key) AS (
  -- System & Company Admins: full Feature 022 access
  SELECT r.key, fk.perm_key
  FROM public.roles r
  CROSS JOIN feature_022_keys fk
  WHERE r.key IN ('super_admin', 'system_owner', 'company_admin')

  UNION ALL
  -- Sales Representative / Associate / POS Cashier: read/resolve + override_request only (NO approvals, NO min-price override, NO audit export)
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'sales.pricing.view',
    'sales.pricing.resolve',
    'sales.pricing.customer_specific.view',
    'sales.pricing.override_request'
  )
  WHERE r.key IN ('sales_representative', 'sales_associate', 'pos_cashier', 'cashier')

  UNION ALL
  -- Sales Supervisor / POS Supervisor: override within limit + policy-based approval + view min price & audit
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'sales.pricing.view',
    'sales.pricing.resolve',
    'sales.pricing.customer_specific.view',
    'sales.pricing.override',
    'sales.pricing.override_request',
    'sales.pricing.override_approve',
    'sales.pricing.override_reject',
    'sales.pricing.minimum_price.view',
    'sales.pricing.audit.view'
  )
  WHERE r.key IN ('sales_supervisor', 'pos_supervisor')

  UNION ALL
  -- Sales Manager: Settings view/general/approvals, override + approvals + min-price exception, customer pricing CRUD (no delete), audit view
  SELECT 'sales_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'sales.settings.view',
    'sales.settings.update',
    'sales.settings.general.manage',
    'sales.settings.channels.view',
    'sales.settings.approvals.manage',
    'sales.pricing.view',
    'sales.pricing.resolve',
    'sales.pricing.customer_specific.view',
    'sales.pricing.customer_specific.create',
    'sales.pricing.customer_specific.update',
    'sales.pricing.override',
    'sales.pricing.override_request',
    'sales.pricing.override_approve',
    'sales.pricing.override_reject',
    'sales.pricing.minimum_price.view',
    'sales.pricing.minimum_price.override',
    'sales.pricing.audit.view',
    'sales.promotions.channels.view'
  )

  UNION ALL
  -- Pricing Manager: Full pricing governance, override policies, minimum prices, customer pricing, audit view + export
  SELECT 'pricing_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'sales.settings.view',
    'sales.settings.update',
    'sales.settings.pricing.manage',
    'sales.settings.override_limits.manage',
    'sales.settings.minimum_price.manage',
    'sales.settings.customer_pricing.manage',
    'sales.pricing.view',
    'sales.pricing.resolve',
    'sales.pricing.customer_specific.view',
    'sales.pricing.customer_specific.create',
    'sales.pricing.customer_specific.update',
    'sales.pricing.customer_specific.delete',
    'sales.pricing.override',
    'sales.pricing.override_approve',
    'sales.pricing.override_reject',
    'sales.pricing.minimum_price.view',
    'sales.pricing.minimum_price.manage',
    'sales.pricing.minimum_price.override',
    'sales.pricing.audit.view',
    'sales.pricing.audit.export',
    'sales.promotions.channels.view',
    'users.pricing_policy.manage',
    'roles.pricing_policy.manage'
  )

  UNION ALL
  -- Marketing Manager: Promotion settings & channel eligibility
  SELECT 'marketing_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'sales.settings.view',
    'sales.settings.update',
    'sales.settings.promotions.manage',
    'sales.settings.channels.view',
    'sales.pricing.view',
    'sales.pricing.audit.view',
    'sales.promotions.channels.view',
    'sales.promotions.channels.manage'
  )

  UNION ALL
  -- Channel Manager: Sales channels & default channel assignments for users & roles
  SELECT 'channel_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'sales.settings.view',
    'sales.settings.update',
    'sales.settings.channels.view',
    'sales.settings.channels.manage',
    'sales.settings.default_channel.manage',
    'sales.channels.assign_users',
    'sales.channels.assign_roles',
    'users.sales_channel.manage',
    'roles.sales_channel.manage',
    'sales.pricing.view',
    'sales.pricing.customer_specific.view',
    'sales.pricing.minimum_price.view',
    'sales.pricing.audit.view',
    'sales.promotions.channels.view',
    'sales.promotions.channels.manage'
  )

  UNION ALL
  -- Sales Auditor & Auditor: Read-only settings, pricing, promotions, and audit view/export
  SELECT 'sales_auditor', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'sales.settings.view',
    'sales.settings.channels.view',
    'sales.pricing.view',
    'sales.pricing.customer_specific.view',
    'sales.pricing.minimum_price.view',
    'sales.pricing.audit.view',
    'sales.pricing.audit.export',
    'sales.promotions.channels.view'
  )

  UNION ALL
  SELECT 'auditor', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'sales.settings.view',
    'sales.settings.channels.view',
    'sales.pricing.view',
    'sales.pricing.customer_specific.view',
    'sales.pricing.minimum_price.view',
    'sales.pricing.audit.view',
    'sales.promotions.channels.view'
  )
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_perm_map m
JOIN public.roles r ON r.key = m.role_key
JOIN public.permissions p ON p.key = m.perm_key
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 3. Record idempotent audit log entry
INSERT INTO public.security_audit_logs (
  event_type,
  target_entity_type,
  target_entity_id,
  new_values,
  reason
)
SELECT
  'RBAC_SALES_PRICING_CHANNELS_MIGRATED',
  'MODULE',
  'sales_pricing_channels_022',
  jsonb_build_object(
    'feature', '022-sales-pricing-channels',
    'new_permissions_count', 34,
    'migration', '20261202000003_sales_pricing_channels_rbac_seed'
  ),
  'Feature 022 additive RBAC permissions and non-destructive baseline role grants'
WHERE NOT EXISTS (
  SELECT 1 FROM public.security_audit_logs
  WHERE event_type = 'RBAC_SALES_PRICING_CHANNELS_MIGRATED'
    AND target_entity_id = 'sales_pricing_channels_022'
);

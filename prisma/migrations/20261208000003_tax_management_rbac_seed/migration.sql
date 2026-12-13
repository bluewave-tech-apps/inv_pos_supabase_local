-- =============================================================================
-- Migration: 20261208000003_tax_management_rbac_seed
-- Feature: 023-tax-management-module
-- Description: Enable taxes module navigation (/taxes), register 10 standalone
--              tax screens, idempotently upsert all 26 tax permissions, and
--              apply conservative baseline role_permissions grants.
-- =============================================================================

-- 1. Enable navigation & routePrefix on existing `taxes` module (id: 17)
UPDATE public.modules
SET
  name = 'Tax Management',
  description = 'Centralized tax definitions, effective rates, groups, rules, exemptions, and tax reports',
  icon = 'Percent',
  route_prefix = '/taxes',
  is_nav_visible = TRUE,
  is_active = TRUE
WHERE key = 'taxes';

-- 2. Upsert Tax Management screens
WITH screen_seed (key, name, description, route_path, required_permission_key, display_order, is_nav_visible) AS (
  VALUES
    ('taxes.list', 'Tax Master List', 'Company tax definitions, calculation methods, sequences, and statuses', '/taxes', 'taxes.view', 10, TRUE),
    ('taxes.create', 'Create Tax', 'Create new percentage or fixed-amount company tax definition', '/taxes/new', 'taxes.create', 15, FALSE),
    ('taxes.edit', 'Tax Detail & Edit', 'Inspect and update company tax configuration and effective rates', '/taxes/$taxId', 'taxes.view', 16, FALSE),
    ('taxes.rates', 'Tax Rate History', 'Manage effective-dated non-overlapping tax rate timelines', '/taxes/rates', 'tax_rates.view', 20, TRUE),
    ('taxes.groups', 'Tax Groups', 'Manage reusable ordered bundles of taxes', '/taxes/groups', 'tax_groups.view', 30, TRUE),
    ('taxes.rules', 'Tax Rules', 'Conditional tax rules by channel, branch, customer, or category with approval queue', '/taxes/rules', 'tax_rules.view', 40, TRUE),
    ('taxes.exemptions', 'Tax Exemptions', 'Customer and customer-group tax exemption certificates and approvals', '/taxes/exemptions', 'tax_exemptions.view', 50, TRUE),
    ('taxes.settings', 'Tax Settings', 'Company pricing mode, rounding, conflict resolution, and override governance settings', '/taxes/settings', 'tax_settings.view', 60, TRUE),
    ('taxes.reports', 'Tax Reports', 'Summary, rate, product, category, branch, channel, exemption, and reconciliation reports', '/taxes/reports', 'tax_reports.view', 70, TRUE),
    ('taxes.audit', 'Tax Audit History', 'Immutable audit trail for tax configuration, rates, rules, exemptions, and overrides', '/taxes/audit', 'tax_audit.view', 80, TRUE)
)
INSERT INTO public.screens (
  module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible
)
SELECT
  m.id,
  s.key,
  s.name,
  s.description,
  s.route_path,
  s.required_permission_key,
  s.display_order,
  TRUE,
  s.is_nav_visible
FROM screen_seed s
JOIN public.modules m ON m.key = 'taxes'
ON CONFLICT (key) DO UPDATE SET
  module_id = EXCLUDED.module_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  route_path = EXCLUDED.route_path,
  required_permission_key = EXCLUDED.required_permission_key,
  display_order = EXCLUDED.display_order,
  is_active = TRUE,
  is_nav_visible = EXCLUDED.is_nav_visible;

-- 3. Idempotently insert/update all 26 Tax Management permissions
WITH perm_seed (key, module_key, resource, action, display_name, description, sensitivity) AS (
  VALUES
    ('taxes.view', 'taxes', 'taxes', 'view', 'View Taxes', 'View company tax definitions and details', 'STANDARD'),
    ('taxes.create', 'taxes', 'taxes', 'create', 'Create Taxes', 'Create company percentage or fixed tax definitions', 'ELEVATED'),
    ('taxes.update', 'taxes', 'taxes', 'update', 'Update Taxes', 'Modify company tax definitions', 'ELEVATED'),
    ('taxes.deactivate', 'taxes', 'taxes', 'deactivate', 'Deactivate Taxes', 'Deactivate company taxes without deleting historical references', 'SENSITIVE'),
    ('tax_rates.view', 'taxes', 'tax_rates', 'view', 'View Tax Rates', 'View effective-dated tax rate history', 'STANDARD'),
    ('tax_rates.create', 'taxes', 'tax_rates', 'create', 'Create Tax Rates', 'Add effective-dated percentage or fixed tax rates', 'ELEVATED'),
    ('tax_rates.update', 'taxes', 'tax_rates', 'update', 'Update Tax Rates', 'Modify or deactivate tax rate history entries', 'SENSITIVE'),
    ('tax_groups.view', 'taxes', 'tax_groups', 'view', 'View Tax Groups', 'View reusable company tax groups', 'STANDARD'),
    ('tax_groups.manage', 'taxes', 'tax_groups', 'manage', 'Manage Tax Groups', 'Create and update tax groups and tax sequences', 'ELEVATED'),
    ('tax_rules.view', 'taxes', 'tax_rules', 'view', 'View Tax Rules', 'View conditional tax rules and evaluation priorities', 'STANDARD'),
    ('tax_rules.create', 'taxes', 'tax_rules', 'create', 'Create Tax Rules', 'Create conditional tax rules', 'ELEVATED'),
    ('tax_rules.update', 'taxes', 'tax_rules', 'update', 'Update Tax Rules', 'Modify conditional tax rules', 'ELEVATED'),
    ('tax_rules.approve', 'taxes', 'tax_rules', 'approve', 'Approve Tax Rules', 'Approve or reject pending conditional tax rules', 'CRITICAL'),
    ('tax_assignments.view', 'taxes', 'tax_assignments', 'view', 'View Tax Assignments', 'View product and variant tax assignments and inheritance', 'STANDARD'),
    ('tax_assignments.manage', 'taxes', 'tax_assignments', 'manage', 'Manage Tax Assignments', 'Assign taxes and tax groups to products and configure variant overrides', 'ELEVATED'),
    ('tax_exemptions.view', 'taxes', 'tax_exemptions', 'view', 'View Tax Exemptions', 'View customer and customer-group tax exemption certificates', 'STANDARD'),
    ('tax_exemptions.manage', 'taxes', 'tax_exemptions', 'manage', 'Manage Tax Exemptions', 'Create and update customer tax exemption requests', 'SENSITIVE'),
    ('tax_exemptions.approve', 'taxes', 'tax_exemptions', 'approve', 'Approve Tax Exemptions', 'Approve, reject, or revoke customer tax exemptions', 'CRITICAL'),
    ('tax_settings.view', 'taxes', 'tax_settings', 'view', 'View Tax Settings', 'View company tax calculation, rounding, and override defaults', 'STANDARD'),
    ('tax_settings.update', 'taxes', 'tax_settings', 'update', 'Update Tax Settings', 'Modify company-level tax calculation and governance settings', 'CRITICAL'),
    ('taxes.calculate', 'taxes', 'taxes', 'calculate', 'Calculate Taxes', 'Invoke centralized tax resolution and calculation engine', 'STANDARD'),
    ('tax_override.request', 'taxes', 'tax_override', 'request', 'Request Tax Override', 'Request manual tax override approval on POS or sales order lines', 'SENSITIVE'),
    ('tax_override.approve', 'taxes', 'tax_override', 'approve', 'Approve Tax Override', 'Approve or reject manual tax override requests', 'CRITICAL'),
    ('tax_reports.view', 'taxes', 'tax_reports', 'view', 'View Tax Reports', 'View company tax summary, breakdown, and reconciliation reports', 'STANDARD'),
    ('tax_reports.export', 'taxes', 'tax_reports', 'export', 'Export Tax Reports', 'Export tax reports to CSV or Excel', 'SENSITIVE'),
    ('tax_audit.view', 'taxes', 'tax_audit', 'view', 'View Tax Audit History', 'View immutable tax configuration, exemption, and override audit logs', 'SENSITIVE')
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

-- 4. Conservative non-destructive baseline role_permissions grants (ON CONFLICT DO NOTHING)
WITH feature_023_keys (perm_key) AS (
  VALUES
    ('taxes.view'), ('taxes.create'), ('taxes.update'), ('taxes.deactivate'),
    ('tax_rates.view'), ('tax_rates.create'), ('tax_rates.update'),
    ('tax_groups.view'), ('tax_groups.manage'),
    ('tax_rules.view'), ('tax_rules.create'), ('tax_rules.update'), ('tax_rules.approve'),
    ('tax_assignments.view'), ('tax_assignments.manage'),
    ('tax_exemptions.view'), ('tax_exemptions.manage'), ('tax_exemptions.approve'),
    ('tax_settings.view'), ('tax_settings.update'),
    ('taxes.calculate'), ('tax_override.request'), ('tax_override.approve'),
    ('tax_reports.view'), ('tax_reports.export'), ('tax_audit.view')
),
role_perm_map (role_key, perm_key) AS (
  SELECT r.key, fk.perm_key
  FROM public.roles r
  CROSS JOIN feature_023_keys fk
  WHERE r.key IN ('super_admin', 'system_owner', 'company_admin')

  UNION ALL
  SELECT 'accountant', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'taxes.view', 'taxes.create', 'taxes.update',
    'tax_rates.view', 'tax_rates.create', 'tax_rates.update',
    'tax_groups.view', 'tax_groups.manage',
    'tax_rules.view', 'tax_rules.create', 'tax_rules.update',
    'tax_assignments.view', 'tax_exemptions.view', 'tax_exemptions.manage',
    'tax_settings.view', 'taxes.calculate', 'tax_override.request',
    'tax_reports.view', 'tax_reports.export', 'tax_audit.view'
  )

  UNION ALL
  SELECT 'sales_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'taxes.view', 'tax_rates.view', 'tax_groups.view', 'tax_rules.view',
    'tax_assignments.view', 'tax_exemptions.view', 'tax_exemptions.manage',
    'tax_settings.view', 'taxes.calculate', 'tax_override.request', 'tax_override.approve',
    'tax_reports.view', 'tax_reports.export'
  )

  UNION ALL
  SELECT 'pricing_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'taxes.view', 'tax_rates.view', 'tax_groups.view', 'tax_groups.manage',
    'tax_rules.view', 'tax_assignments.view', 'tax_assignments.manage',
    'tax_exemptions.view', 'tax_settings.view', 'taxes.calculate', 'tax_reports.view'
  )

  UNION ALL
  SELECT 'product_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'taxes.view', 'tax_rates.view', 'tax_groups.view',
    'tax_assignments.view', 'tax_assignments.manage', 'taxes.calculate'
  )

  UNION ALL
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'taxes.view', 'tax_rates.view', 'tax_groups.view', 'tax_rules.view',
    'tax_assignments.view', 'tax_exemptions.view', 'tax_settings.view',
    'taxes.calculate', 'tax_override.request', 'tax_override.approve', 'tax_reports.view'
  )
  WHERE r.key IN ('pos_supervisor', 'sales_supervisor')

  UNION ALL
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'taxes.view', 'tax_assignments.view', 'tax_exemptions.view',
    'taxes.calculate', 'tax_override.request'
  )
  WHERE r.key IN ('pos_cashier', 'cashier', 'sales_representative', 'sales_associate')

  UNION ALL
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'taxes.view', 'tax_rates.view', 'tax_groups.view', 'tax_rules.view',
    'tax_assignments.view', 'tax_exemptions.view', 'tax_settings.view',
    'taxes.calculate', 'tax_reports.view', 'tax_reports.export', 'tax_audit.view'
  )
  WHERE r.key IN ('auditor', 'compliance_auditor', 'sales_auditor')
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT
  r.id,
  p.id
FROM role_perm_map m
JOIN public.roles r ON r.key = m.role_key
JOIN public.permissions p ON p.key = m.perm_key
ON CONFLICT (role_id, permission_id) DO NOTHING;

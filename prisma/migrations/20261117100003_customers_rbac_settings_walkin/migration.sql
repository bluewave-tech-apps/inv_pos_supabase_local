-- =============================================================================
-- Migration: 20261117100003_customers_rbac_settings_walkin
-- Description: Seed WORK address_type, upsert customers module/screens/
--              granular permissions, provision missing business roles
--              (credit_manager, customer_service, delivery_manager, delivery_driver),
--              map role permissions, and idempotently seed customer_settings,
--              CUS document sequence, and permanent CUS-WALKIN customer.
-- =============================================================================

-- 1. Ensure WORK address_type exists
INSERT INTO public.address_types (code, name, description, is_active)
VALUES ('WORK', 'Work Address', 'Customer workplace or business office address', TRUE)
ON CONFLICT (code) DO NOTHING;

-- 2. Ensure customers module is registered
INSERT INTO public.modules (id, key, name, description, icon, route_prefix, display_order, is_active, is_nav_visible)
VALUES (
  10,
  'customers',
  'Customers & CRM',
  'Centralized customer master profiles, groups, tags, addresses, credit governance, and activity timeline',
  'UserCheck',
  '/customers',
  100,
  TRUE,
  TRUE
)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  route_prefix = EXCLUDED.route_prefix,
  is_active = TRUE,
  is_nav_visible = TRUE;

-- 3. Upsert Customer Management screens
SELECT setval(pg_get_serial_sequence('public.screens', 'id'), COALESCE((SELECT MAX(id) FROM public.screens), 1));

WITH screen_seed (module_key, key, name, description, route_path, required_permission_key, display_order, is_nav_visible) AS (
  VALUES
    ('customers', 'customers.directory', 'Customer Directory', 'Company-wide searchable directory of Individual and Business customers', '/customers', 'customers.view', 10, TRUE),
    ('customers', 'customers.create', 'Create Customer', 'Register new Individual or Business customer profile', '/customers/create', 'customers.create', 15, TRUE),
    ('customers', 'customers.detail', 'Customer Profile & Tabs', 'Full 360-degree customer profile with addresses, contacts, credit, notes, docs, and timeline', '/customers/$customerId', 'customers.view', 20, FALSE),
    ('customers', 'customers.edit', 'Edit Customer', 'Update customer details and subtype information', '/customers/$customerId/edit', 'customers.update', 25, FALSE),
    ('customers', 'customers.groups', 'Customer Groups', 'Manage customer pricing & credit policy groups', '/customers/groups', 'customers.groups.view', 30, TRUE),
    ('customers', 'customers.groups.create', 'Create Customer Group', 'Create a new customer group with price list and credit defaults', '/customers/groups/create', 'customers.groups.manage', 32, FALSE),
    ('customers', 'customers.groups.detail', 'Customer Group Details', 'Inspect group defaults and assigned customers', '/customers/groups/$groupId', 'customers.groups.view', 34, FALSE),
    ('customers', 'customers.tags', 'Customer Tags', 'Manage customer segmentation tags', '/customers/tags', 'customers.tags.view', 40, TRUE),
    ('customers', 'customers.credit', 'Customer Credit & Holds', 'Monitor customer credit exposure and manage credit holds', '/customers/credit', 'customers.credit.view', 50, TRUE),
    ('customers', 'customers.credit_approvals', 'Credit Approval Queue', 'Approve or reject pending customer credit limit changes', '/customers/credit-approvals', 'customers.credit.approve', 55, TRUE),
    ('customers', 'customers.merge', 'Merge Customers', 'Merge duplicate customer profiles into a surviving master record', '/customers/merge', 'customers.merge', 60, TRUE),
    ('customers', 'customers.import_export', 'Customer Import & Export', 'Bulk CSV import with duplicate checks and filtered CSV export', '/customers/import-export', 'customers.import', 70, TRUE),
    ('customers', 'customers.reports', 'Customer Reports', 'Customer KPIs, segmentation, acquisition, and credit summaries', '/customers/reports', 'customers.reports.view', 80, TRUE),
    ('customers', 'customers.settings', 'Customer Settings', 'Configure required fields, duplicate policies, approvals, and credit rules', '/customers/settings', 'customers.settings.view', 90, TRUE)
)
INSERT INTO public.screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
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
JOIN public.modules m ON m.key = s.module_key
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  route_path = EXCLUDED.route_path,
  required_permission_key = EXCLUDED.required_permission_key,
  display_order = EXCLUDED.display_order,
  is_active = TRUE,
  is_nav_visible = EXCLUDED.is_nav_visible;

-- 4. Upsert all granular customers.* permissions
WITH perm_seed (key, resource, action, display_name, description, sensitivity) AS (
  VALUES
    ('customers.view', 'customer', 'view', 'View Customer Directory', 'View company-wide customer directory and profiles', 'STANDARD'),
    ('customers.create', 'customer', 'create', 'Create Customer', 'Register new Individual or Business customers', 'STANDARD'),
    ('customers.update', 'customer', 'update', 'Update Customer', 'Edit customer profiles and subtype details', 'STANDARD'),
    ('customers.activate', 'customer', 'activate', 'Activate Customer', 'Activate inactive customers', 'STANDARD'),
    ('customers.deactivate', 'customer', 'deactivate', 'Deactivate Customer', 'Deactivate customers without deleting historical records', 'ELEVATED'),
    ('customers.block', 'customer', 'block', 'Block Customer', 'Block customers from new transactions', 'SENSITIVE'),
    ('customers.unblock', 'customer', 'unblock', 'Unblock Customer', 'Restore blocked customers to active status', 'SENSITIVE'),
    ('customers.archive', 'customer', 'archive', 'Archive Customer', 'Soft-archive non-walkin customers', 'SENSITIVE'),
    ('customers.approve', 'customer', 'approve', 'Approve Customer', 'Approve pending customer registrations', 'ELEVATED'),
    ('customers.reject', 'customer', 'reject', 'Reject Customer', 'Reject pending customer registrations', 'ELEVATED'),
    ('customers.merge', 'customer', 'merge', 'Merge Customers', 'Merge duplicate customer accounts into a master record', 'CRITICAL'),
    ('customers.import', 'customer', 'import', 'Import Customers', 'Bulk import customers via CSV', 'ELEVATED'),
    ('customers.export', 'customer', 'export', 'Export Customers', 'Export customer directory and profiles to CSV', 'SENSITIVE'),
    ('customers.pos.select', 'pos', 'select', 'Select Customer in POS', 'Search and attach customers during POS checkout', 'STANDARD'),
    ('customers.pos.quick_create', 'pos', 'quick_create', 'Quick-Create Customer in POS', 'Quickly create customers from POS terminal', 'STANDARD'),
    ('customers.duplicates.override', 'duplicates', 'override', 'Override Duplicate Warning', 'Save customer despite duplicate warning policy match', 'SENSITIVE'),
    ('customers.groups.view', 'groups', 'view', 'View Customer Groups', 'View customer groups, pricing defaults, and members', 'STANDARD'),
    ('customers.groups.manage', 'groups', 'manage', 'Manage Customer Groups', 'Create, update, activate, and deactivate customer groups', 'ELEVATED'),
    ('customers.groups.assign', 'groups', 'assign', 'Assign Customer Group', 'Assign or reassign customers to groups', 'STANDARD'),
    ('customers.tags.view', 'tags', 'view', 'View Customer Tags', 'View customer segmentation tags', 'STANDARD'),
    ('customers.tags.manage', 'tags', 'manage', 'Manage Customer Tags', 'Create, edit, and assign customer tags', 'STANDARD'),
    ('customers.addresses.view', 'addresses', 'view', 'View Customer Addresses', 'View customer billing and shipping addresses', 'STANDARD'),
    ('customers.addresses.manage', 'addresses', 'manage', 'Manage Customer Addresses', 'Add, edit, set default, and soft-archive customer addresses', 'STANDARD'),
    ('customers.contacts.view', 'contacts', 'view', 'View Customer Contacts', 'View business customer contact persons', 'STANDARD'),
    ('customers.contacts.manage', 'contacts', 'manage', 'Manage Customer Contacts', 'Add, edit, and deactivate customer contacts', 'STANDARD'),
    ('customers.credit.view', 'credit', 'view', 'View Customer Credit', 'View credit limits, exposure, overdue invoices, and holds', 'SENSITIVE'),
    ('customers.credit.update', 'credit', 'update', 'Update Customer Credit', 'Modify customer credit limits and payment terms', 'CRITICAL'),
    ('customers.credit.approve', 'credit', 'approve', 'Approve Credit Limit', 'Approve or reject pending customer credit limit changes', 'CRITICAL'),
    ('customers.credit.hold', 'credit', 'hold', 'Place Credit Hold', 'Place customer accounts on credit hold', 'SENSITIVE'),
    ('customers.credit.release', 'credit', 'release', 'Release Credit Hold', 'Release active customer credit holds', 'CRITICAL'),
    ('customers.notes.view', 'notes', 'view', 'View Customer Notes', 'View internal staff notes on customers', 'STANDARD'),
    ('customers.notes.manage', 'notes', 'manage', 'Manage Customer Notes', 'Create, edit, pin, and delete customer notes', 'STANDARD'),
    ('customers.documents.view', 'documents', 'view', 'View Customer Documents', 'View metadata and generate signed URLs for private documents', 'SENSITIVE'),
    ('customers.documents.manage', 'documents', 'manage', 'Manage Customer Documents', 'Upload and remove private customer documents', 'SENSITIVE'),
    ('customers.history.view', 'history', 'view', 'View Customer Timeline', 'View cross-module customer activity timeline', 'STANDARD'),
    ('customers.audit.view', 'audit', 'view', 'View Customer Audit Logs', 'Inspect immutable customer management audit logs', 'SENSITIVE'),
    ('customers.reports.view', 'reports', 'view', 'View Customer Reports', 'View customer KPIs and analytics reports', 'STANDARD'),
    ('customers.settings.view', 'settings', 'view', 'View Customer Settings', 'View customer module configuration settings', 'ELEVATED'),
    ('customers.settings.manage', 'settings', 'manage', 'Manage Customer Settings', 'Update customer module policies and defaults', 'CRITICAL')
)
INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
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
JOIN public.modules m ON m.key = 'customers'
ON CONFLICT (key) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  sensitivity = EXCLUDED.sensitivity,
  is_active = TRUE;

-- 5. Upsert new business roles if missing
INSERT INTO public.roles (id, key, name, description, role_type, is_system_protected, is_active)
VALUES
  (gen_random_uuid(), 'credit_manager', 'Credit Manager', 'Governs customer credit profiles, credit approvals, holds, and AR risk', 'BUSINESS', FALSE, TRUE),
  (gen_random_uuid(), 'customer_service', 'Customer Service Representative', 'Handles customer onboarding, profiles, addresses, contacts, notes, and documents', 'BUSINESS', FALSE, TRUE),
  (gen_random_uuid(), 'delivery_manager', 'Delivery Manager', 'Oversees customer shipping addresses, recipient contacts, and dispatch coordination', 'BUSINESS', FALSE, TRUE),
  (gen_random_uuid(), 'delivery_driver', 'Delivery Driver', 'Receives assigned delivery recipient and shipping snapshot only (no customer directory)', 'BUSINESS', FALSE, TRUE)
ON CONFLICT (key) DO NOTHING;

-- 6. Grant customers.* permissions to roles
WITH role_perm_map (role_key, perm_key) AS (
  -- Super Admin & Company Admin: all customers.*
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key LIKE 'customers.%'
  WHERE r.key IN ('super_admin', 'company_admin')

  UNION ALL
  -- Branch Manager / Store Manager
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'customers.customer.view','customers.customer.manage',
    'customers.view','customers.create','customers.update',
    'customers.activate','customers.deactivate','customers.block','customers.unblock',
    'customers.approve','customers.reject',
    'customers.pos.select','customers.pos.quick_create','customers.duplicates.override',
    'customers.groups.view','customers.groups.manage','customers.groups.assign',
    'customers.tags.view','customers.tags.manage',
    'customers.addresses.view','customers.addresses.manage',
    'customers.contacts.view','customers.contacts.manage',
    'customers.credit.view','customers.credit.hold','customers.credit.release',
    'customers.notes.view','customers.notes.manage',
    'customers.documents.view','customers.documents.manage',
    'customers.history.view','customers.reports.view','customers.settings.view'
  )
  WHERE r.key IN ('branch_manager', 'store_manager')

  UNION ALL
  -- Sales Manager
  SELECT 'sales_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'customers.customer.view','customers.customer.manage',
    'customers.view','customers.create','customers.update',
    'customers.activate','customers.deactivate','customers.block','customers.unblock','customers.archive',
    'customers.approve','customers.reject','customers.merge','customers.import','customers.export',
    'customers.pos.select','customers.pos.quick_create','customers.duplicates.override',
    'customers.groups.view','customers.groups.manage','customers.groups.assign',
    'customers.tags.view','customers.tags.manage',
    'customers.addresses.view','customers.addresses.manage',
    'customers.contacts.view','customers.contacts.manage',
    'customers.credit.view','customers.credit.update','customers.credit.hold','customers.credit.release',
    'customers.notes.view','customers.notes.manage',
    'customers.documents.view','customers.documents.manage',
    'customers.history.view','customers.reports.view','customers.settings.view'
  )

  UNION ALL
  -- Sales Representative / Sales Associate
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'customers.customer.view','customers.customer.manage',
    'customers.view','customers.create','customers.update',
    'customers.pos.select','customers.pos.quick_create',
    'customers.groups.view','customers.tags.view','customers.tags.manage',
    'customers.addresses.view','customers.addresses.manage',
    'customers.contacts.view','customers.contacts.manage',
    'customers.notes.view','customers.notes.manage',
    'customers.history.view'
  )
  WHERE r.key IN ('sales_representative', 'sales_associate')

  UNION ALL
  -- POS Cashiers
  SELECT r.key, p.key
  FROM public.roles r
  JOIN public.permissions p ON p.key IN (
    'customers.view','customers.create',
    'customers.pos.select','customers.pos.quick_create',
    'customers.groups.view','customers.tags.view','customers.addresses.view'
  )
  WHERE r.key IN ('pos_cashier', 'cashier', 'senior_cashier')

  UNION ALL
  -- Accountant
  SELECT 'accountant', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'customers.customer.view','customers.view',
    'customers.groups.view','customers.tags.view',
    'customers.credit.view','customers.credit.update','customers.credit.approve',
    'customers.credit.hold','customers.credit.release',
    'customers.history.view','customers.audit.view','customers.reports.view','customers.export'
  )

  UNION ALL
  -- Credit Manager
  SELECT 'credit_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'customers.customer.view','customers.view',
    'customers.groups.view','customers.tags.view',
    'customers.credit.view','customers.credit.update','customers.credit.approve',
    'customers.credit.hold','customers.credit.release',
    'customers.notes.view','customers.notes.manage',
    'customers.documents.view','customers.history.view','customers.reports.view'
  )

  UNION ALL
  -- Customer Service
  SELECT 'customer_service', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'customers.customer.view','customers.customer.manage',
    'customers.view','customers.create','customers.update',
    'customers.activate','customers.deactivate',
    'customers.groups.view','customers.groups.assign',
    'customers.tags.view','customers.tags.manage',
    'customers.addresses.view','customers.addresses.manage',
    'customers.contacts.view','customers.contacts.manage',
    'customers.notes.view','customers.notes.manage',
    'customers.documents.view','customers.documents.manage',
    'customers.history.view'
  )

  UNION ALL
  -- Delivery Manager
  SELECT 'delivery_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'customers.view','customers.addresses.view','customers.addresses.manage',
    'customers.contacts.view','customers.history.view'
  )
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT DISTINCT r.id, p.id
FROM role_perm_map rpm
JOIN public.roles r ON r.key = rpm.role_key
JOIN public.permissions p ON p.key = rpm.perm_key
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 7. Seed CUS document sequence, permanent CUS-WALKIN customer, and customer_settings for active companies
DO $$
DECLARE
  comp RECORD;
  v_walkin_id BIGINT;
BEGIN
  FOR comp IN SELECT id FROM public.companies WHERE is_active = TRUE LOOP
    -- Document sequence for CUS
    INSERT INTO public.document_sequences (company_id, document_type, prefix, current_val, padding_length, yearly_reset)
    SELECT comp.id, 'CUSTOMER', 'CUS', 0, 6, FALSE
    WHERE NOT EXISTS (
      SELECT 1 FROM public.document_sequences
      WHERE company_id = comp.id AND branch_id IS NULL AND terminal_id IS NULL AND document_type = 'CUSTOMER'
    );

    -- Walk-in customer
    SELECT id INTO v_walkin_id
    FROM public.customers
    WHERE company_id = comp.id AND (is_walkin = TRUE OR customer_code = 'CUS-WALKIN')
    LIMIT 1;

    IF v_walkin_id IS NULL THEN
      INSERT INTO public.customers (
        company_id, customer_code, customer_type, name, source, status,
        approval_status, is_walkin, allow_credit_sales, is_active
      )
      VALUES (
        comp.id, 'CUS-WALKIN', 'INDIVIDUAL', 'Walk-in Customer', 'POS', 'ACTIVE',
        'NOT_REQUIRED', TRUE, FALSE, TRUE
      )
      RETURNING id INTO v_walkin_id;

      INSERT INTO public.customer_individual_details (customer_id, customer_type, first_name, last_name)
      VALUES (v_walkin_id, 'INDIVIDUAL', 'Walk-in', 'Customer')
      ON CONFLICT (customer_id) DO NOTHING;
    ELSE
      UPDATE public.customers
      SET is_walkin = TRUE, status = 'ACTIVE', allow_credit_sales = FALSE, is_active = TRUE, deleted_at = NULL
      WHERE id = v_walkin_id;

      INSERT INTO public.customer_individual_details (customer_id, customer_type, first_name, last_name)
      VALUES (v_walkin_id, 'INDIVIDUAL', 'Walk-in', 'Customer')
      ON CONFLICT (customer_id) DO NOTHING;
    END IF;

    -- Customer settings
    INSERT INTO public.customer_settings (
      company_id, approval_required, phone_required, email_required, group_required,
      duplicate_phone_check, duplicate_email_check, duplicate_tax_number_check,
      allow_duplicate_override, auto_code_enabled, credit_enabled, credit_approval_required,
      address_required_for_delivery, walkin_customer_id
    )
    VALUES (
      comp.id, FALSE, FALSE, FALSE, FALSE,
      'WARNING', 'WARNING', 'BLOCK',
      TRUE, TRUE, TRUE, FALSE,
      TRUE, v_walkin_id
    )
    ON CONFLICT (company_id) DO UPDATE SET
      walkin_customer_id = COALESCE(public.customer_settings.walkin_customer_id, EXCLUDED.walkin_customer_id);
  END LOOP;
END $$;

-- =============================================================================
-- Migration: 20261117100002_customers_rls_and_storage
-- Description: Enable Supabase RLS on all Customer Management tables using
--              public.current_company_id() and public.has_permission(text),
--              and provision the private 'customer-documents' Storage bucket.
-- =============================================================================

-- 1. Enable RLS on all customer tables
ALTER TABLE public.customer_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_individual_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_business_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_tag_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_group_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_credit_limit_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_merge_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_external_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_settings ENABLE ROW LEVEL SECURITY;

-- 2. Service role full bypass policies
DO $$
DECLARE
  t TEXT;
  customer_tables TEXT[] := ARRAY[
    'customer_groups',
    'customers',
    'customer_individual_details',
    'customer_business_details',
    'customer_addresses',
    'customer_contacts',
    'customer_tags',
    'customer_tag_assignments',
    'customer_group_history',
    'customer_credit_profiles',
    'customer_credit_holds',
    'customer_credit_limit_history',
    'customer_notes',
    'customer_documents',
    'customer_merge_history',
    'customer_audit_logs',
    'customer_external_references',
    'customer_settings'
  ];
BEGIN
  FOREACH t IN ARRAY customer_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_service_role_all ON public.%I', t, t);
    EXECUTE format('CREATE POLICY %I_service_role_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t, t);
  END LOOP;
END $$;

-- 3. Authenticated policies enforcing company scope & granular permissions

-- customers
DROP POLICY IF EXISTS customers_select_policy ON public.customers;
CREATE POLICY customers_select_policy ON public.customers
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.view')
      OR public.has_permission('customers.customer.view')
      OR public.has_permission('customers.pos.select')
      OR public.has_permission('pos.customer.select')
    )
  );

DROP POLICY IF EXISTS customers_insert_policy ON public.customers;
CREATE POLICY customers_insert_policy ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.create')
      OR public.has_permission('customers.customer.manage')
      OR public.has_permission('customers.pos.quick_create')
      OR public.has_permission('pos.customer.quick_create')
    )
  );

DROP POLICY IF EXISTS customers_update_policy ON public.customers;
CREATE POLICY customers_update_policy ON public.customers
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.update')
      OR public.has_permission('customers.customer.manage')
      OR public.has_permission('customers.approve')
      OR public.has_permission('customers.reject')
      OR public.has_permission('customers.block')
      OR public.has_permission('customers.unblock')
      OR public.has_permission('customers.activate')
      OR public.has_permission('customers.deactivate')
      OR public.has_permission('customers.archive')
      OR public.has_permission('customers.merge')
    )
  )
  WITH CHECK (company_id = public.current_company_id());

-- subtype tables
DROP POLICY IF EXISTS customer_individual_details_select_policy ON public.customer_individual_details;
CREATE POLICY customer_individual_details_select_policy ON public.customer_individual_details
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id
        AND c.company_id = public.current_company_id()
        AND (
          public.has_permission('customers.view')
          OR public.has_permission('customers.customer.view')
          OR public.has_permission('customers.pos.select')
        )
    )
  );

DROP POLICY IF EXISTS customer_business_details_select_policy ON public.customer_business_details;
CREATE POLICY customer_business_details_select_policy ON public.customer_business_details
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id
        AND c.company_id = public.current_company_id()
        AND (
          public.has_permission('customers.view')
          OR public.has_permission('customers.customer.view')
          OR public.has_permission('customers.pos.select')
        )
    )
  );

-- customer_groups
DROP POLICY IF EXISTS customer_groups_select_policy ON public.customer_groups;
CREATE POLICY customer_groups_select_policy ON public.customer_groups
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.groups.view')
      OR public.has_permission('customers.view')
      OR public.has_permission('customers.customer.view')
      OR public.has_permission('customers.pos.select')
      OR public.has_permission('pos.customer.select')
    )
  );

-- customer_tags & customer_tag_assignments
DROP POLICY IF EXISTS customer_tags_select_policy ON public.customer_tags;
CREATE POLICY customer_tags_select_policy ON public.customer_tags
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.tags.view')
      OR public.has_permission('customers.view')
      OR public.has_permission('customers.customer.view')
    )
  );

DROP POLICY IF EXISTS customer_tag_assignments_select_policy ON public.customer_tag_assignments;
CREATE POLICY customer_tag_assignments_select_policy ON public.customer_tag_assignments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id
        AND c.company_id = public.current_company_id()
        AND (
          public.has_permission('customers.tags.view')
          OR public.has_permission('customers.view')
          OR public.has_permission('customers.customer.view')
        )
    )
  );

-- customer_addresses & customer_contacts
DROP POLICY IF EXISTS customer_addresses_select_policy ON public.customer_addresses;
CREATE POLICY customer_addresses_select_policy ON public.customer_addresses
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.addresses.view')
      OR public.has_permission('customers.view')
      OR public.has_permission('customers.customer.view')
    )
  );

DROP POLICY IF EXISTS customer_contacts_select_policy ON public.customer_contacts;
CREATE POLICY customer_contacts_select_policy ON public.customer_contacts
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.contacts.view')
      OR public.has_permission('customers.view')
      OR public.has_permission('customers.customer.view')
    )
  );

-- customer_credit_profiles, customer_credit_holds & credit limit history (strictly gated)
DROP POLICY IF EXISTS customer_credit_profiles_select_policy ON public.customer_credit_profiles;
CREATE POLICY customer_credit_profiles_select_policy ON public.customer_credit_profiles
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.credit.view')
      OR public.has_permission('sales.credit.view')
    )
  );

DROP POLICY IF EXISTS customer_credit_holds_select_policy ON public.customer_credit_holds;
CREATE POLICY customer_credit_holds_select_policy ON public.customer_credit_holds
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.credit.view')
      OR public.has_permission('sales.credit.view')
    )
  );

DROP POLICY IF EXISTS customer_credit_limit_history_select_policy ON public.customer_credit_limit_history;
CREATE POLICY customer_credit_limit_history_select_policy ON public.customer_credit_limit_history
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.credit.view')
      OR public.has_permission('sales.credit.view')
    )
  );

-- customer_notes, customer_documents (private), history, merge, audit, external_refs, settings
DROP POLICY IF EXISTS customer_notes_select_policy ON public.customer_notes;
CREATE POLICY customer_notes_select_policy ON public.customer_notes
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.notes.view')
      OR public.has_permission('customers.view')
    )
  );

DROP POLICY IF EXISTS customer_documents_select_policy ON public.customer_documents;
CREATE POLICY customer_documents_select_policy ON public.customer_documents
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('customers.documents.view')
  );

DROP POLICY IF EXISTS customer_group_history_select_policy ON public.customer_group_history;
CREATE POLICY customer_group_history_select_policy ON public.customer_group_history
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.history.view')
      OR public.has_permission('customers.view')
    )
  );

DROP POLICY IF EXISTS customer_merge_history_select_policy ON public.customer_merge_history;
CREATE POLICY customer_merge_history_select_policy ON public.customer_merge_history
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.audit.view')
      OR public.has_permission('customers.merge')
    )
  );

DROP POLICY IF EXISTS customer_audit_logs_select_policy ON public.customer_audit_logs;
CREATE POLICY customer_audit_logs_select_policy ON public.customer_audit_logs
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('customers.audit.view')
  );

DROP POLICY IF EXISTS customer_external_references_select_policy ON public.customer_external_references;
CREATE POLICY customer_external_references_select_policy ON public.customer_external_references
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.view')
      OR public.has_permission('sales_channels.orders.view')
    )
  );

DROP POLICY IF EXISTS customer_settings_select_policy ON public.customer_settings;
CREATE POLICY customer_settings_select_policy ON public.customer_settings
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('customers.settings.view')
      OR public.has_permission('customers.view')
      OR public.has_permission('customers.pos.select')
    )
  );

-- 4. Private Supabase Storage bucket 'customer-documents'
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'customer-documents',
  'customer-documents',
  FALSE,
  26214400,
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = EXCLUDED.file_size_limit;

-- Feature 013: Supabase RLS Policies & RBAC Registry Seeds

-- 1. Enable RLS across all 22 tables
ALTER TABLE promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_condition_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_exclusions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_stacking_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_application_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_return_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotion_calculation_logs ENABLE ROW LEVEL SECURITY;

-- 2. Service role bypass policies + authenticated company/branch/RBAC policies
DO $$
DECLARE
  v_tables TEXT[] := ARRAY[
    'promotions',
    'promotion_versions',
    'promotion_condition_groups',
    'promotion_conditions',
    'promotion_rewards',
    'promotion_scopes',
    'promotion_channels',
    'promotion_exclusions',
    'promotion_stacking_rules',
    'promotion_schedules',
    'coupon_campaigns',
    'coupons',
    'coupon_assignments',
    'coupon_reservations',
    'coupon_redemptions',
    'promotion_applications',
    'promotion_application_lines',
    'promotion_usages',
    'promotion_return_adjustments',
    'promotion_settings',
    'promotion_audit_logs',
    'promotion_calculation_logs'
  ];
  v_tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    FOREACH v_tbl IN ARRAY v_tables LOOP
      EXECUTE format('DROP POLICY IF EXISTS "service_role_all_%s" ON %I', v_tbl, v_tbl);
      EXECUTE format('CREATE POLICY "service_role_all_%s" ON %I FOR ALL TO service_role USING (TRUE) WITH CHECK (TRUE)', v_tbl, v_tbl);
    END LOOP;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- Direct company_id tables
    DROP POLICY IF EXISTS "auth_promotions_select" ON promotions;
    CREATE POLICY "auth_promotions_select" ON promotions FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND public.has_permission('promotions.promotion.view', NULL, NULL));

    DROP POLICY IF EXISTS "auth_promotions_write" ON promotions;
    CREATE POLICY "auth_promotions_write" ON promotions FOR ALL TO authenticated
      USING (company_id = public.current_company_id())
      WITH CHECK (company_id = public.current_company_id() AND (public.has_permission('promotions.promotion.create', NULL, NULL) OR public.has_permission('promotions.promotion.update', NULL, NULL)));

    DROP POLICY IF EXISTS "auth_promotion_versions_select" ON promotion_versions;
    CREATE POLICY "auth_promotion_versions_select" ON promotion_versions FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND public.has_permission('promotions.promotion.view', NULL, NULL));

    DROP POLICY IF EXISTS "auth_promotion_versions_write" ON promotion_versions;
    CREATE POLICY "auth_promotion_versions_write" ON promotion_versions FOR ALL TO authenticated
      USING (company_id = public.current_company_id())
      WITH CHECK (company_id = public.current_company_id() AND (public.has_permission('promotions.promotion.create', NULL, NULL) OR public.has_permission('promotions.promotion.update', NULL, NULL)));

    -- Child version rule tables
    DROP POLICY IF EXISTS "auth_promo_cond_groups_all" ON promotion_condition_groups;
    CREATE POLICY "auth_promo_cond_groups_all" ON promotion_condition_groups FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_conditions_all" ON promotion_conditions;
    CREATE POLICY "auth_promo_conditions_all" ON promotion_conditions FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_condition_groups cg JOIN promotion_versions pv ON pv.id = cg.promotion_version_id WHERE cg.id = condition_group_id AND pv.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotion_condition_groups cg JOIN promotion_versions pv ON pv.id = cg.promotion_version_id WHERE cg.id = condition_group_id AND pv.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_rewards_all" ON promotion_rewards;
    CREATE POLICY "auth_promo_rewards_all" ON promotion_rewards FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_scopes_all" ON promotion_scopes;
    CREATE POLICY "auth_promo_scopes_all" ON promotion_scopes FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_channels_all" ON promotion_channels;
    CREATE POLICY "auth_promo_channels_all" ON promotion_channels FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_schedules_all" ON promotion_schedules;
    CREATE POLICY "auth_promo_schedules_all" ON promotion_schedules FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotion_versions pv WHERE pv.id = promotion_version_id AND pv.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_exclusions_all" ON promotion_exclusions;
    CREATE POLICY "auth_promo_exclusions_all" ON promotion_exclusions FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotions p WHERE p.id = promotion_id AND p.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotions p WHERE p.id = promotion_id AND p.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_promo_stacking_all" ON promotion_stacking_rules;
    CREATE POLICY "auth_promo_stacking_all" ON promotion_stacking_rules FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM promotions p WHERE p.id = promotion_id AND p.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM promotions p WHERE p.id = promotion_id AND p.company_id = public.current_company_id()));

    -- Private Coupon Protection & Campaign Access
    DROP POLICY IF EXISTS "auth_coupon_campaigns_all" ON coupon_campaigns;
    CREATE POLICY "auth_coupon_campaigns_all" ON coupon_campaigns FOR ALL TO authenticated
      USING (company_id = public.current_company_id() AND (NOT is_private OR public.has_permission('promotions.coupon_campaign.view', NULL, NULL)))
      WITH CHECK (company_id = public.current_company_id() AND public.has_permission('promotions.coupon_campaign.create', NULL, NULL));

    DROP POLICY IF EXISTS "auth_coupons_select" ON coupons;
    CREATE POLICY "auth_coupons_select" ON coupons FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND (public.has_permission('promotions.coupon.view', NULL, NULL) OR public.has_permission('promotions.coupon.validate', NULL, NULL)));

    DROP POLICY IF EXISTS "auth_coupons_write" ON coupons;
    CREATE POLICY "auth_coupons_write" ON coupons FOR INSERT TO authenticated
      WITH CHECK (company_id = public.current_company_id() AND public.has_permission('promotions.coupon.generate', NULL, NULL));

    DROP POLICY IF EXISTS "auth_coupon_assignments_all" ON coupon_assignments;
    CREATE POLICY "auth_coupon_assignments_all" ON coupon_assignments FOR ALL TO authenticated
      USING (EXISTS (SELECT 1 FROM coupons c WHERE c.id = coupon_id AND c.company_id = public.current_company_id()))
      WITH CHECK (EXISTS (SELECT 1 FROM coupons c WHERE c.id = coupon_id AND c.company_id = public.current_company_id()));

    DROP POLICY IF EXISTS "auth_coupon_reservations_all" ON coupon_reservations;
    CREATE POLICY "auth_coupon_reservations_all" ON coupon_reservations FOR ALL TO authenticated
      USING (company_id = public.current_company_id())
      WITH CHECK (company_id = public.current_company_id());

    -- Branch-scoped Financial & Application records
    DROP POLICY IF EXISTS "auth_coupon_redemptions_select" ON coupon_redemptions;
    CREATE POLICY "auth_coupon_redemptions_select" ON coupon_redemptions FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND (branch_id IS NULL OR public.has_branch_scope(branch_id)));

    DROP POLICY IF EXISTS "auth_promo_apps_select" ON promotion_applications;
    CREATE POLICY "auth_promo_apps_select" ON promotion_applications FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND public.has_branch_scope(branch_id));

    DROP POLICY IF EXISTS "auth_promo_app_lines_select" ON promotion_application_lines;
    CREATE POLICY "auth_promo_app_lines_select" ON promotion_application_lines FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM promotion_applications pa WHERE pa.id = promotion_application_id AND pa.company_id = public.current_company_id() AND public.has_branch_scope(pa.branch_id)));

    DROP POLICY IF EXISTS "auth_promo_usages_select" ON promotion_usages;
    CREATE POLICY "auth_promo_usages_select" ON promotion_usages FOR SELECT TO authenticated
      USING (company_id = public.current_company_id());

    DROP POLICY IF EXISTS "auth_promo_returns_select" ON promotion_return_adjustments;
    CREATE POLICY "auth_promo_returns_select" ON promotion_return_adjustments FOR SELECT TO authenticated
      USING (company_id = public.current_company_id());

    DROP POLICY IF EXISTS "auth_promo_settings_select" ON promotion_settings;
    CREATE POLICY "auth_promo_settings_select" ON promotion_settings FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND public.has_permission('promotions.settings.view', NULL, NULL));

    DROP POLICY IF EXISTS "auth_promo_settings_update" ON promotion_settings;
    CREATE POLICY "auth_promo_settings_update" ON promotion_settings FOR UPDATE TO authenticated
      USING (company_id = public.current_company_id() AND public.has_permission('promotions.settings.manage', NULL, NULL))
      WITH CHECK (company_id = public.current_company_id() AND public.has_permission('promotions.settings.manage', NULL, NULL));

    DROP POLICY IF EXISTS "auth_promo_audit_select" ON promotion_audit_logs;
    CREATE POLICY "auth_promo_audit_select" ON promotion_audit_logs FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND public.has_permission('promotions.audit_log.view', NULL, NULL));

    DROP POLICY IF EXISTS "auth_promo_calc_logs_select" ON promotion_calculation_logs;
    CREATE POLICY "auth_promo_calc_logs_select" ON promotion_calculation_logs FOR SELECT TO authenticated
      USING (company_id = public.current_company_id() AND (branch_id IS NULL OR public.has_branch_scope(branch_id)));
  END IF;
END $$;

-- 3. Idempotent RBAC Seeds (Module, 13 Screens, 36 Permissions, 11 Roles & Mappings)
INSERT INTO modules (key, name, description, icon, route_prefix, display_order, is_active, is_nav_visible)
VALUES ('promotions', 'Promotions & Coupon Engine', 'Enterprise commercial promotions, coupon campaigns, stacking governance, simulation, and ROI analytics', 'TicketPercent', '/promotions', 46, TRUE, TRUE)
ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, route_prefix = EXCLUDED.route_prefix;

DO $$
DECLARE
  v_mod_id SMALLINT;
BEGIN
  SELECT id INTO v_mod_id FROM modules WHERE key = 'promotions';

  INSERT INTO screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
  VALUES
    (v_mod_id, 'promotions.catalog.list', 'Promotions Catalog', 'Searchable list of all promotions, statuses, channels, and versions', '/promotions', 'promotions.promotion.view', 10, TRUE, TRUE),
    (v_mod_id, 'promotions.catalog.create', 'Create Promotion', '7-step commercial promotion builder wizard', '/promotions/create', 'promotions.promotion.create', 20, TRUE, TRUE),
    (v_mod_id, 'promotions.catalog.detail', 'Promotion Detail & Versions', 'Version history, conditions, rewards, scope, coupons, and audit timeline', '/promotions/$promotionId', 'promotions.promotion.view', 25, TRUE, FALSE),
    (v_mod_id, 'promotions.governance.approvals', 'Promotion Approvals Queue', 'Pending promotion approvals with immutable rule inspection', '/promotions/approvals', 'promotions.promotion.approve', 30, TRUE, TRUE),
    (v_mod_id, 'promotions.coupons.campaigns', 'Coupon Campaigns', 'Manage coupon generation batches and redemption rules', '/promotions/coupon-campaigns', 'promotions.coupon_campaign.view', 40, TRUE, TRUE),
    (v_mod_id, 'promotions.coupons.campaign_create', 'Create Coupon Campaign', 'Configure bulk or customer-specific coupon batches', '/promotions/coupon-campaigns/create', 'promotions.coupon_campaign.create', 45, TRUE, TRUE),
    (v_mod_id, 'promotions.coupons.codes', 'Coupon Codes Registry', 'Search, reserve, release, assign, and disable coupon codes', '/promotions/coupons', 'promotions.coupon.view', 50, TRUE, TRUE),
    (v_mod_id, 'promotions.coupons.detail', 'Coupon Detail & Ledger', 'Inspect individual coupon reservations and redemption ledger', '/promotions/coupons/$couponId', 'promotions.coupon.view', 55, TRUE, FALSE),
    (v_mod_id, 'promotions.engine.simulator', 'Promotion Simulator', 'Side-effect-free cart dry-run calculation and stacking trace', '/promotions/simulator', 'promotions.simulator.run', 60, TRUE, TRUE),
    (v_mod_id, 'promotions.analytics.dashboard', 'Promotions Dashboard', 'KPIs, active campaigns, discount ROI, and channel mix', '/promotions/dashboard', 'promotions.dashboard.view', 70, TRUE, TRUE),
    (v_mod_id, 'promotions.analytics.reports', 'Promotions Reports', '10 analytical reports across discounts, coupons, gifts, and returns', '/promotions/reports', 'promotions.reports.view', 80, TRUE, TRUE),
    (v_mod_id, 'promotions.governance.audit_logs', 'Promotion Audit Logs', 'Immutable log of promotion, approval, coupon, and override events', '/promotions/audit-logs', 'promotions.audit_log.view', 90, TRUE, TRUE),
    (v_mod_id, 'promotions.governance.settings', 'Promotion Settings', 'Global stacking limits, fallback policies, gift rules, and return clawbacks', '/promotions/settings', 'promotions.settings.view', 100, TRUE, TRUE)
  ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, route_path = EXCLUDED.route_path, required_permission_key = EXCLUDED.required_permission_key;

  INSERT INTO permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
  VALUES
    (gen_random_uuid(), 'promotions.promotion.view', v_mod_id, 'promotion', 'view', 'View Promotions', 'View promotions catalog and version snapshots', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.promotion.create', v_mod_id, 'promotion', 'create', 'Create Promotion', 'Create draft promotions and build rules', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.promotion.update', v_mod_id, 'promotion', 'update', 'Update Draft Promotion', 'Edit unlocked draft promotion versions', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.promotion.submit', v_mod_id, 'promotion', 'submit', 'Submit Promotion', 'Submit draft promotion version for approval', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.promotion.approve', v_mod_id, 'promotion', 'approve', 'Approve Promotion', 'Approve pending promotion version', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.promotion.reject', v_mod_id, 'promotion', 'reject', 'Reject Promotion', 'Reject pending promotion version', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.promotion.publish', v_mod_id, 'promotion', 'publish', 'Publish Promotion', 'Lock and publish approved promotion version', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.promotion.pause', v_mod_id, 'promotion', 'pause', 'Pause / Resume Promotion', 'Pause or resume active promotions', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.promotion.expire', v_mod_id, 'promotion', 'expire', 'Expire Promotion', 'Force expire active or scheduled promotion', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.promotion.archive', v_mod_id, 'promotion', 'archive', 'Archive Promotion', 'Archive completed or draft promotion', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.promotion.clone', v_mod_id, 'promotion', 'clone', 'Clone Promotion', 'Clone existing promotion into new draft', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.promotion.version', v_mod_id, 'promotion', 'version', 'Create Promotion Version', 'Fork locked promotion into new editable draft version', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon_campaign.view', v_mod_id, 'coupon_campaign', 'view', 'View Coupon Campaigns', 'View coupon campaign metadata', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon_campaign.create', v_mod_id, 'coupon_campaign', 'create', 'Create Coupon Campaign', 'Create new coupon campaigns', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.view', v_mod_id, 'coupon', 'view', 'View Coupons', 'View coupon codes and usage history', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.generate', v_mod_id, 'coupon', 'generate', 'Generate Coupon Codes', 'Bulk generate secure random coupon codes', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.coupon.assign', v_mod_id, 'coupon', 'assign', 'Assign Coupons', 'Assign coupons to specific customers', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.validate', v_mod_id, 'coupon', 'validate', 'Validate Coupon', 'Validate coupon eligibility in cart or checkout', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.reserve', v_mod_id, 'coupon', 'reserve', 'Reserve Coupon', 'Place short-lived checkout reservation on coupon', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.redeem', v_mod_id, 'coupon', 'redeem', 'Redeem Coupon', 'Consume and finalize coupon redemption', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.release', v_mod_id, 'coupon', 'release', 'Release Coupon Reservation', 'Release unused coupon reservation', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.coupon.disable', v_mod_id, 'coupon', 'disable', 'Disable Coupon', 'Disable or cancel issued coupon code', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.coupon.export', v_mod_id, 'coupon', 'export', 'Export Coupon Codes', 'Export campaign coupon codes to CSV', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.calculation.execute', v_mod_id, 'calculation', 'execute', 'Execute Promotion Calculation', 'Run server-side promotion engine on transactions', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.simulator.run', v_mod_id, 'simulator', 'run', 'Run Promotion Simulator', 'Run dry-run promotion simulations', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.pos.apply', v_mod_id, 'pos', 'apply', 'Apply Promotions at POS', 'Apply automatic promotions and coupons at POS checkout', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.pos.manual_override', v_mod_id, 'pos', 'manual_override', 'Manual Discount Override', 'Authorize manual discount overrides at POS', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'promotions.gift.override', v_mod_id, 'gift', 'override', 'Gift Substitute Override', 'Authorize substitute or manual override for out-of-stock gifts', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.return.evaluate', v_mod_id, 'return', 'evaluate', 'Evaluate Return Promotions', 'Calculate promotion clawbacks and gift deductions on returns', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.return.override', v_mod_id, 'return', 'override', 'Override Return Promotion Policy', 'Override automated return clawback or gift deduction', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'promotions.dashboard.view', v_mod_id, 'dashboard', 'view', 'View Promotions Dashboard', 'View executive KPIs and charts', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.reports.view', v_mod_id, 'reports', 'view', 'View Promotions Reports', 'View promotional analytics reports', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.reports.export', v_mod_id, 'reports', 'export', 'Export Promotions Reports', 'Export promotion performance and redemption CSV/reports', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.audit_log.view', v_mod_id, 'audit_log', 'view', 'View Promotion Audit Logs', 'Inspect immutable promotion governance audit logs', 'SENSITIVE', TRUE),
    (gen_random_uuid(), 'promotions.settings.view', v_mod_id, 'settings', 'view', 'View Promotion Settings', 'View company-wide promotion rules and limits', 'STANDARD', TRUE),
    (gen_random_uuid(), 'promotions.settings.manage', v_mod_id, 'settings', 'manage', 'Manage Promotion Settings', 'Modify global promotion caps, fallback, and approval policies', 'CRITICAL', TRUE)
  ON CONFLICT (key) DO UPDATE SET display_name = EXCLUDED.display_name, sensitivity = EXCLUDED.sensitivity;

  -- Seed missing spec business roles idempotently
  INSERT INTO roles (id, key, name, description, role_type, is_system_protected, is_active)
  VALUES
    (gen_random_uuid(), 'system_owner', 'System Owner', 'Full unrestricted authority over all promotions, coupons, overrides, and settings', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'marketing_manager', 'Marketing Manager', 'Manages promotion strategy, campaigns, coupon generation, publishing, and reporting', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'marketing_specialist', 'Marketing Specialist', 'Creates draft promotions, configures rules/coupons, and runs dry-run simulations', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'promotion_approver', 'Promotion Approver', 'Dedicated governance approver reviewing submitted promotions before publish', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'sales_manager', 'Sales Manager', 'Oversees commercial offers, B2B/POS execution, returns evaluation, and sales ROI', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'branch_manager', 'Branch Manager', 'Branch-level supervisor for POS overrides, gift substitutions, and return policy adjustments', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'pos_cashier', 'POS Cashier', 'Executes POS transactions with automatic promotions and coupon validate/reserve/redeem', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'pos_supervisor', 'POS Supervisor', 'Floor supervisor authorized for manual discount, gift, and return overrides', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'auditor', 'Auditor', 'Read-only inspection of promotions, coupons, financial reports, and audit logs', 'BUSINESS', FALSE, TRUE)
  ON CONFLICT (key) DO NOTHING;

  -- Map super_admin & system_owner to all promotions permissions
  INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM roles r
  CROSS JOIN permissions p
  WHERE r.key IN ('super_admin', 'system_owner') AND p.module_id = v_mod_id
  ON CONFLICT DO NOTHING;
END $$;


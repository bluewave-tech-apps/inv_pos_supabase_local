-- =============================================================================
-- Migration: 20261202110001_promotions_approval_bypass_sod
-- Description: Add promotions.promotion.bypass_sod permission for Segregation of
--              Duties (SoD) self-approval bypass, grant to super_admin and
--              system_owner, and record immutable security audit log entry.
-- =============================================================================

-- 1. Insert promotions.promotion.bypass_sod idempotently under 'promotions' module
INSERT INTO public.permissions (
  id,
  key,
  module_id,
  resource,
  action,
  display_name,
  description,
  sensitivity,
  is_active
)
SELECT
  gen_random_uuid(),
  'promotions.promotion.bypass_sod',
  m.id,
  'promotion',
  'bypass_sod',
  'Bypass Promotion Approval SoD',
  'Allow self-approval of promotion versions submitted by the same user and override Segregation of Duties',
  'CRITICAL',
  TRUE
FROM public.modules m
WHERE m.key = 'promotions'
ON CONFLICT (key) DO UPDATE SET
  module_id = EXCLUDED.module_id,
  resource = EXCLUDED.resource,
  action = EXCLUDED.action,
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  sensitivity = EXCLUDED.sensitivity,
  is_active = TRUE;

-- 2. Grant promotions.promotion.bypass_sod to super_admin and system_owner
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'promotions.promotion.bypass_sod'
WHERE r.key IN ('super_admin', 'system_owner')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 3. Record immutable security audit log entry
INSERT INTO public.security_audit_logs (
  event_type,
  target_entity_type,
  target_entity_id,
  new_values,
  reason
)
SELECT
  'RBAC_PROMOTION_BYPASS_SOD_MIGRATED',
  'PERMISSION',
  'promotions.promotion.bypass_sod',
  jsonb_build_object(
    'permission_key', 'promotions.promotion.bypass_sod',
    'roles', jsonb_build_array('super_admin', 'system_owner'),
    'migration', '20261202110001_promotions_approval_bypass_sod'
  ),
  'Add promotions.promotion.bypass_sod permission and grant to super_admin and system_owner'
WHERE NOT EXISTS (
  SELECT 1 FROM public.security_audit_logs
  WHERE event_type = 'RBAC_PROMOTION_BYPASS_SOD_MIGRATED'
    AND target_entity_id = 'promotions.promotion.bypass_sod'
);

-- =============================================================================
-- Migration: 20261201000001_price_list_deactivate_permission
-- Description: Add products.price_list.deactivate permission for Enable/Disable
--              lifecycle checks, grant to super_admin/company_admin/pricing_manager,
--              and align price_lists_update RLS policy.
-- =============================================================================

-- 1. Insert products.price_list.deactivate idempotently under 'price_lists' module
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
  'products.price_list.deactivate',
  m.id,
  'price_list',
  'deactivate',
  'Disable Master Price List',
  'Disable an active master price list to exclude it from channel assignments and price resolution',
  'SENSITIVE',
  TRUE
FROM public.modules m
WHERE m.key = 'price_lists'
ON CONFLICT (key) DO UPDATE SET
  module_id = EXCLUDED.module_id,
  resource = EXCLUDED.resource,
  action = EXCLUDED.action,
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  sensitivity = EXCLUDED.sensitivity,
  is_active = TRUE;

-- 2. Grant products.price_list.deactivate (and companion price list lifecycle permissions)
--    to super_admin, company_admin, channel_manager, general_manager, and pricing_manager
WITH role_perm_map (role_key, perm_key) AS (
  SELECT 'super_admin', 'products.price_list.deactivate'
  UNION ALL
  SELECT r_key, p.key
  FROM (VALUES ('company_admin'), ('channel_manager'), ('general_manager')) AS rk(r_key)
  CROSS JOIN public.permissions p
  WHERE p.key IN (
    'products.price_list.view',
    'products.price_list.activate',
    'products.price_list.deactivate',
    'products.price_list.archive'
  )
  UNION ALL
  SELECT 'pricing_manager', p.key
  FROM public.permissions p
  WHERE p.key IN (
    'products.price_list.view',
    'products.price_list.activate',
    'products.price_list.deactivate'
  )
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_perm_map m
JOIN public.roles r ON r.key = m.role_key
JOIN public.permissions p ON p.key = m.perm_key
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 3. Align price_lists_update RLS policy with lifecycle permissions
DROP POLICY IF EXISTS "price_lists_update" ON public.price_lists;
CREATE POLICY "price_lists_update" ON public.price_lists
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.price_list.update')
      OR public.has_permission('products.price_list.activate')
      OR public.has_permission('products.price_list.deactivate')
      OR public.has_permission('products.price_list.archive')
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND (
      public.has_permission('products.price_list.update')
      OR public.has_permission('products.price_list.activate')
      OR public.has_permission('products.price_list.deactivate')
      OR public.has_permission('products.price_list.archive')
    )
  );

-- 4. Record immutable security audit log entry
INSERT INTO public.security_audit_logs (
  event_type,
  target_entity_type,
  target_entity_id,
  new_values,
  reason
)
SELECT
  'RBAC_PRICE_LIST_DEACTIVATE_MIGRATED',
  'PERMISSION',
  'products.price_list.deactivate',
  jsonb_build_object(
    'permission_key', 'products.price_list.deactivate',
    'migration', '20261201000001_price_list_deactivate_permission'
  ),
  'Add products.price_list.deactivate permission for Master Price List disable toggle and RLS alignment'
WHERE NOT EXISTS (
  SELECT 1 FROM public.security_audit_logs
  WHERE event_type = 'RBAC_PRICE_LIST_DEACTIVATE_MIGRATED'
    AND target_entity_id = 'products.price_list.deactivate'
);

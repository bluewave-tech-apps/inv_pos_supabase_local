/**
 * Idempotent Seed Script: Feature 022 (Sales Settings, Advanced Pricing Rules & Sales Channels)
 * Safe to run repeatedly on dev, staging, and production-like databases:
 * - Upserts all 34 Feature 022 permissions
 * - Applies non-destructive baseline role_permissions grants (skipDuplicates)
 * - Ensures each active company has a PricingSetting row with safe Feature 022 defaults
 *
 * Run: pnpm tsx prisma/seeds/sales-pricing-channels.seed.ts
 */

import 'dotenv/config'
import { prisma } from '../../src/lib/db/prisma'
import { STANDARD_PERMISSIONS } from '../../src/modules/rbac/registry/permissions.catalog'
import { DEFAULT_ROLES } from '../../src/modules/rbac/registry/default-roles'

const FEATURE_022_PERMISSION_PREFIXES = [
  'sales.settings.',
  'sales.channels.assign_',
  'sales.pricing.',
  'sales.promotions.channels.',
  'users.sales_channel.',
  'roles.sales_channel.',
  'users.pricing_policy.',
  'roles.pricing_policy.',
]

function isFeature022Permission(key: string): boolean {
  return FEATURE_022_PERMISSION_PREFIXES.some((prefix) => key.startsWith(prefix))
}

export async function seedSalesPricingChannels() {
  const modules = await prisma.module.findMany({ select: { id: true, key: true } })
  const moduleByKey = new Map(modules.map((m) => [m.key, m.id]))

  const f022Perms = STANDARD_PERMISSIONS.filter((p) => isFeature022Permission(p.key))
  let upsertedPermissions = 0

  for (const perm of f022Perms) {
    const moduleId = moduleByKey.get(perm.moduleKey)
    if (!moduleId) continue
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: {
        moduleId,
        resource: perm.resource,
        action: perm.action,
        displayName: perm.displayName,
        description: perm.description,
        sensitivity: perm.sensitivity,
        isActive: true,
      },
      create: {
        key: perm.key,
        moduleId,
        resource: perm.resource,
        action: perm.action,
        displayName: perm.displayName,
        description: perm.description,
        sensitivity: perm.sensitivity,
        isActive: true,
      },
    })
    upsertedPermissions++
  }

  const dbRoles = await prisma.role.findMany({ select: { id: true, key: true } })
  const roleByKey = new Map(dbRoles.map((r) => [r.key, r.id]))
  const dbPerms = await prisma.permission.findMany({
    where: { key: { in: f022Perms.map((p) => p.key) } },
    select: { id: true, key: true },
  })
  const permByKey = new Map(dbPerms.map((p) => [p.key, p.id]))

  const rolePermRows: Array<{ roleId: string; permissionId: string }> = []
  for (const roleDef of DEFAULT_ROLES) {
    const roleId = roleByKey.get(roleDef.key)
    if (!roleId) continue
    for (const permKey of roleDef.defaultPermissionKeys) {
      if (!isFeature022Permission(permKey)) continue
      const permissionId = permByKey.get(permKey)
      if (!permissionId) continue
      rolePermRows.push({ roleId, permissionId })
    }
  }

  let grantedRolePermissions = 0
  if (rolePermRows.length > 0) {
    const res = await prisma.rolePermission.createMany({
      data: rolePermRows,
      skipDuplicates: true,
    })
    grantedRolePermissions = res.count
  }

  // Ensure every active company has a PricingSetting record (additive, never overwrites existing)
  const companies = await prisma.company.findMany({
    where: { isActive: true },
    select: { id: true },
  })
  let ensuredPricingSettings = 0
  for (const c of companies) {
    const existing = await prisma.pricingSetting.findUnique({
      where: { companyId: c.id },
      select: { id: true },
    })
    if (!existing) {
      await prisma.pricingSetting.create({
        data: {
          companyId: c.id,
          missingMinPriceBehavior: 'ALLOW',
          minPricePromoInteraction: 'BLOCK_REQUIRE_APPROVAL',
          freeItemMinPricePolicy: 'EXEMPT_APPROVED_PROMO',
          defaultRecalculationPolicy: 'PROMPT_ON_OVERRIDE',
          allowSelfApprovalOverride: false,
          allowSelfApprovalMinPrice: false,
        },
      })
      ensuredPricingSettings++
    }
  }

  return {
    upsertedPermissions,
    grantedRolePermissions,
    ensuredPricingSettings,
  }
}

const isDirectExecution =
  process.argv[1]?.replace(/\\/g, '/').endsWith('prisma/seeds/sales-pricing-channels.seed.ts')

if (isDirectExecution) {
  seedSalesPricingChannels()
    .then((summary) => {
      console.log('[seed:sales-pricing-channels] Completed:', JSON.stringify(summary))
      return prisma.$disconnect()
    })
    .catch((err) => {
      console.error('[seed:sales-pricing-channels] Failed:', err)
      return prisma.$disconnect().finally(() => process.exit(1))
    })
}

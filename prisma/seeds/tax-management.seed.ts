/**
 * Idempotent Seed Script: Feature 023 (Centralized Tax Management Module)
 * Safe to run repeatedly on dev, staging, and production databases:
 * - Ensures taxes module navigation metadata is enabled
 * - Upserts all 26 Tax Management permissions
 * - Applies non-destructive baseline role_permissions grants (skipDuplicates)
 * - Ensures each active company has a TaxSetting row with safe defaults
 *
 * Run: pnpm tsx prisma/seeds/tax-management.seed.ts
 */

import 'dotenv/config'
import { fileURLToPath } from 'node:url'
import { prisma } from '../../src/lib/db/prisma'
import { DEFAULT_ROLES } from '../../src/modules/rbac/registry/default-roles'
import { STANDARD_PERMISSIONS } from '../../src/modules/rbac/registry/permissions.catalog'

export const TAX_MANAGEMENT_PERMISSION_KEYS = [
  'taxes.view',
  'taxes.create',
  'taxes.update',
  'taxes.deactivate',
  'tax_rates.view',
  'tax_rates.create',
  'tax_rates.update',
  'tax_groups.view',
  'tax_groups.manage',
  'tax_rules.view',
  'tax_rules.create',
  'tax_rules.update',
  'tax_rules.approve',
  'tax_assignments.view',
  'tax_assignments.manage',
  'tax_exemptions.view',
  'tax_exemptions.manage',
  'tax_exemptions.approve',
  'tax_settings.view',
  'tax_settings.update',
  'taxes.calculate',
  'tax_override.request',
  'tax_override.approve',
  'tax_reports.view',
  'tax_reports.export',
  'tax_audit.view',
] as const

const TAX_PERM_SET = new Set<string>(TAX_MANAGEMENT_PERMISSION_KEYS)

export async function seedTaxManagement() {
  const modules = await prisma.module.findMany({ select: { id: true, key: true } })
  const moduleByKey = new Map(modules.map((m) => [m.key, m.id]))

  const taxModuleId = moduleByKey.get('taxes')
  if (taxModuleId) {
    await prisma.module.update({
      where: { id: taxModuleId },
      data: {
        name: 'Tax Management',
        routePrefix: '/taxes',
        isNavVisible: true,
        isActive: true,
      },
    })
  }

  const taxPerms = STANDARD_PERMISSIONS.filter((p) => TAX_PERM_SET.has(p.key))
  let upsertedPermissions = 0

  for (const perm of taxPerms) {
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
    where: { key: { in: [...TAX_MANAGEMENT_PERMISSION_KEYS] } },
    select: { id: true, key: true },
  })
  const permByKey = new Map(dbPerms.map((p) => [p.key, p.id]))

  const rolePermRows: Array<{ roleId: string; permissionId: string }> = []
  for (const roleDef of DEFAULT_ROLES) {
    const roleId = roleByKey.get(roleDef.key)
    if (!roleId) continue
    for (const permKey of roleDef.defaultPermissionKeys) {
      if (!TAX_PERM_SET.has(permKey)) continue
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

  const companies = await prisma.company.findMany({
    where: { isActive: true },
    select: { id: true },
  })
  let ensuredTaxSettings = 0
  for (const company of companies) {
    const existing = await prisma.taxSetting.findUnique({
      where: { companyId: company.id },
      select: { id: true },
    })
    if (!existing) {
      await prisma.taxSetting.create({
        data: {
          companyId: company.id,
          defaultPricingMode: 'EXCLUSIVE',
          roundingMethod: 'HALF_UP',
          roundingPrecision: 2,
          roundingLevel: 'LINE',
          zeroValueFixedTaxPolicy: 'WAIVE',
          ruleConflictPolicy: 'USE_HIGHEST_PRIORITY',
          allowManualTaxOverride: false,
          requireOverrideApproval: true,
          requireExemptionApproval: true,
          allowSelfApprovalExemption: false,
          allowSelfApprovalOverride: false,
        },
      })
      ensuredTaxSettings++
    }
  }

  return {
    upsertedPermissions,
    grantedRolePermissions,
    ensuredTaxSettings,
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  seedTaxManagement()
    .then((summary) => {
      console.log('Tax Management seed completed:', summary)
      process.exit(0)
    })
    .catch((err) => {
      console.error('Tax Management seed failed:', err)
      process.exit(1)
    })
}

/**
 * Database Seeder: Standard Granular Permissions Catalog
 * Feature: 003-auth-rbac-system
 */

import { prisma } from '../src/lib/db/prisma.ts'
import { STANDARD_PERMISSIONS } from '../src/modules/rbac/registry/permissions.catalog.ts'

async function seedPermissions() {
  console.log(`Seeding ${STANDARD_PERMISSIONS.length} granular permissions...`)

  // Cache modules
  const modules = await prisma.module.findMany()
  const moduleMap = new Map(modules.map((m) => [m.key, m.id]))

  let count = 0
  for (const perm of STANDARD_PERMISSIONS) {
    const moduleId = moduleMap.get(perm.moduleKey)
    if (!moduleId) {
      console.warn(`  ✗ Module not found for permission: ${perm.key} (module: ${perm.moduleKey})`)
      continue
    }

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
    count++
  }

  console.log(`Successfully seeded ${count} granular permissions!`)
}

seedPermissions()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch(async (e) => {
    console.error('Failed to seed permissions:', e)
    await prisma.$disconnect()
    process.exit(1)
  })


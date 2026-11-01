/**
 * Database Seeder: Modules & Screens Catalog
 * Feature: 003-auth-rbac-system
 */

import { prisma } from '../src/lib/db/prisma.ts'
import { STANDARD_MODULES } from '../src/modules/rbac/registry/modules.registry.ts'
import { STANDARD_SCREENS } from '../src/modules/rbac/registry/screens.registry.ts'

async function seedModulesAndScreens() {
  console.log('Seeding 19 standard business modules...')

  const moduleMap = new Map<string, number>()

  for (const mod of STANDARD_MODULES) {
    const record = await prisma.module.upsert({
      where: { key: mod.key },
      update: {
        name: mod.name,
        description: mod.description,
        icon: mod.icon,
        routePrefix: mod.routePrefix,
        displayOrder: mod.displayOrder,
        isNavVisible: mod.isNavVisible,
        isActive: true,
      },
      create: {
        key: mod.key,
        name: mod.name,
        description: mod.description,
        icon: mod.icon,
        routePrefix: mod.routePrefix,
        displayOrder: mod.displayOrder,
        isNavVisible: mod.isNavVisible,
        isActive: true,
      },
    })
    moduleMap.set(mod.key, record.id)
    console.log(`  ✓ Module [${record.id}] ${mod.key}: ${mod.name}`)
  }

  console.log('\nSeeding standard screens registry...')

  for (const screen of STANDARD_SCREENS) {
    const moduleId = moduleMap.get(screen.moduleKey)
    if (!moduleId) {
      console.warn(`  ✗ Module not found for screen: ${screen.key}`)
      continue
    }

    const record = await prisma.screen.upsert({
      where: { key: screen.key },
      update: {
        moduleId,
        name: screen.name,
        description: screen.description,
        routePath: screen.routePath,
        requiredPermissionKey: screen.requiredPermissionKey,
        displayOrder: screen.displayOrder,
        isNavVisible: screen.isNavVisible,
        isActive: true,
      },
      create: {
        moduleId,
        key: screen.key,
        name: screen.name,
        description: screen.description,
        routePath: screen.routePath,
        requiredPermissionKey: screen.requiredPermissionKey,
        displayOrder: screen.displayOrder,
        isNavVisible: screen.isNavVisible,
        isActive: true,
      },
    })
    console.log(`  ✓ Screen: ${record.key} -> ${record.routePath} (Req: ${record.requiredPermissionKey})`)
  }

  console.log('\nSeeding modules and screens completed successfully!')
}

seedModulesAndScreens()
  .catch((e) => {
    console.error('Failed to seed modules and screens:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

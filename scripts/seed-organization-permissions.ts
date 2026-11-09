/**
 * Database Seeder: Organization Branch & Store Permissions & Roles
 */

import { prisma } from '../src/lib/db/prisma.ts'
import { STANDARD_PERMISSIONS } from '../src/modules/rbac/registry/permissions.catalog.ts'
import { DEFAULT_ROLES } from '../src/modules/rbac/registry/default-roles.ts'

async function seedOrganizationPermissions() {
  console.log('Seeding organization permissions...')

  // Cache modules
  const modules = await prisma.module.findMany()
  const moduleMap = new Map(modules.map((m) => [m.key, m.id]))

  const orgPermissions = STANDARD_PERMISSIONS.filter(
    (p) => p.moduleKey === 'organization'
  )

  let count = 0
  for (const perm of orgPermissions) {
    const moduleId = moduleMap.get(perm.moduleKey)
    if (!moduleId) {
      console.warn(`  ✗ Module not found for: ${perm.key}`)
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
  console.log(`Successfully verified/seeded ${count} organization permissions!`)

  // Cache permissions by key
  const permissions = await prisma.permission.findMany()
  const permissionMap = new Map(permissions.map((p) => [p.key, p.id]))

  // Roles to map
  const targetRoles = ['super_admin', 'security_administrator', 'store_manager', 'assistant_manager']

  for (const roleDef of DEFAULT_ROLES.filter((r) => targetRoles.includes(r.key))) {
    const role = await prisma.role.findUnique({
      where: { key: roleDef.key },
    })
    if (!role) {
      console.warn(`  ✗ Role not found: ${roleDef.key}`)
      continue
    }

    let mapped = 0
    for (const permKey of roleDef.defaultPermissionKeys.filter((k) => k.startsWith('organization.'))) {
      const permissionId = permissionMap.get(permKey)
      if (!permissionId) {
        console.warn(`    ✗ Permission not found: ${permKey}`)
        continue
      }

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      })
      mapped++
    }
    console.log(`  ✓ Mapped ${mapped} organization permissions for role [${role.key}]`)
  }

  console.log('Organization permissions and role mappings seed completed successfully!')
}

seedOrganizationPermissions()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch(async (e) => {
    console.error('Failed to seed organization permissions:', e)
    await prisma.$disconnect()
    process.exit(1)
  })


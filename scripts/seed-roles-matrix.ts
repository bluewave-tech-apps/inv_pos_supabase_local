/**
 * Database Seeder: Roles & Permission Matrix Junctions
 * Feature: 003-auth-rbac-system
 */

import { prisma } from '../src/lib/db/prisma.ts'
import { DEFAULT_ROLES } from '../src/modules/rbac/registry/default-roles.ts'

async function seedRolesAndMatrix() {
  console.log(`Seeding ${DEFAULT_ROLES.length} Business and System roles...`)

  // Cache permissions by key
  const permissions = await prisma.permission.findMany()
  const permissionMap = new Map(permissions.map((p) => [p.key, p.id]))

  for (const roleDef of DEFAULT_ROLES) {
    const role = await prisma.role.upsert({
      where: { key: roleDef.key },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        roleType: roleDef.roleType,
        isSystemProtected: roleDef.isSystemProtected,
        isActive: true,
      },
      create: {
        key: roleDef.key,
        name: roleDef.name,
        description: roleDef.description,
        roleType: roleDef.roleType,
        isSystemProtected: roleDef.isSystemProtected,
        isActive: true,
      },
    })

    console.log(`  ✓ Role [${roleDef.roleType}]: ${role.name} (${role.key})`)

    // Seed role-permission junctions (super_admin always receives 100% of active DB permissions)
    const targetPermissionKeys =
      roleDef.key === 'super_admin'
        ? permissions.filter((p) => p.isActive).map((p) => p.key)
        : roleDef.defaultPermissionKeys

    let mapped = 0
    for (const permKey of targetPermissionKeys) {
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
    console.log(`    -> Mapped ${mapped} permissions`)
  }

  console.log('\nSeeding roles and permission matrix completed successfully!')
}

seedRolesAndMatrix()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch(async (e) => {
    console.error('Failed to seed roles and matrix:', e)
    await prisma.$disconnect()
    process.exit(1)
  })


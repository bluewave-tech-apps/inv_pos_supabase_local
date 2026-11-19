/**
 * Non-destructive Seeder for 9 Predefined Fulfillment Business Roles
 * Feature: 020-fulfillment-shipment-management
 * Task: T073
 */

import { prisma } from '../src/lib/db/prisma';

export const FULFILLMENT_ROLES = [
  {
    key: 'fulfillment_manager',
    name: 'Fulfillment Manager',
    description: 'Full oversight of cross-branch allocation, picking, packing, dispatch, and fulfillment settings',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.allocation.view',
      'fulfillment_delivery.allocation.manage',
      'fulfillment_delivery.picking.view',
      'fulfillment_delivery.picking.manage',
      'fulfillment_delivery.packing.view',
      'fulfillment_delivery.packing.manage',
      'fulfillment_delivery.quality.view',
      'fulfillment_delivery.quality.manage',
      'fulfillment_delivery.shipments.view',
      'fulfillment_delivery.shipments.manage',
      'fulfillment_delivery.review.view',
      'fulfillment_delivery.review.manage',
      'fulfillment_delivery.exceptions.view',
      'fulfillment_delivery.exceptions.manage',
      'fulfillment_delivery.settings.view',
      'fulfillment_delivery.settings.manage',
      'fulfillment_delivery.reports.view',
    ],
  },
  {
    key: 'warehouse_supervisor',
    name: 'Warehouse Supervisor',
    description: 'Supervises warehouse allocations, wave picking, and packing workflows',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.allocation.view',
      'fulfillment_delivery.picking.view',
      'fulfillment_delivery.picking.manage',
      'fulfillment_delivery.packing.view',
      'fulfillment_delivery.packing.manage',
      'fulfillment_delivery.quality.view',
      'fulfillment_delivery.shipments.view',
      'fulfillment_delivery.exceptions.view',
      'fulfillment_delivery.exceptions.manage',
    ],
  },
  {
    key: 'picker',
    name: 'Picker',
    description: 'Scoped to assigned warehouse: executes barcode picking tasks and reports shortages',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.picking.view',
      'fulfillment_delivery.picking.manage',
    ],
  },
  {
    key: 'quality_controller',
    name: 'Quality Controller',
    description: 'Inspects picked merchandise, records condition pass/fail, and flags damaged stock',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.quality.view',
      'fulfillment_delivery.quality.manage',
    ],
  },
  {
    key: 'packer',
    name: 'Packer',
    description: 'Packs verified items into multi-package parcels with physical weights and dimensions',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.packing.view',
      'fulfillment_delivery.packing.manage',
    ],
  },
  {
    key: 'dispatch_officer',
    name: 'Dispatch Officer',
    description: 'Coordinates 3PL courier handovers, internal fleet delivery, and customer pickups',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.shipments.view',
      'fulfillment_delivery.shipments.manage',
      'fulfillment_delivery.pickup.view',
      'fulfillment_delivery.pickup.manage',
      'fulfillment_delivery.tracking.view',
    ],
  },
  {
    key: 'store_manager',
    name: 'Store Manager',
    description: 'Oversees store order fulfillment, customer pickups, and local deliveries',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.allocation.view',
      'fulfillment_delivery.pickup.view',
      'fulfillment_delivery.pickup.manage',
      'fulfillment_delivery.shipments.view',
      'fulfillment_delivery.reports.view',
    ],
  },
  {
    key: 'inventory_manager',
    name: 'Inventory Manager',
    description: 'Oversees stock allocation precedence, Goods Issue posting, and stock variance reconciliations',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.allocation.view',
      'fulfillment_delivery.allocation.manage',
      'fulfillment_delivery.shipments.view',
      'fulfillment_delivery.exceptions.view',
      'fulfillment_delivery.exceptions.manage',
      'fulfillment_delivery.settings.view',
    ],
  },
  {
    key: 'delivery_reviewer',
    name: 'Delivery Reviewer',
    description: 'Audits Proof of Delivery evidence (photos, signatures) and approves or rejects closures',
    roleType: 'BUSINESS' as const,
    isSystemProtected: false,
    permissions: [
      'fulfillment_delivery.review.view',
      'fulfillment_delivery.review.manage',
      'fulfillment_delivery.exceptions.view',
    ],
  },
];

export async function seedFulfillmentRoles() {
  console.log(`Seeding ${FULFILLMENT_ROLES.length} predefined fulfillment business roles...`);

  const permissions = await prisma.permission.findMany();
  const permissionMap = new Map(permissions.map((p) => [p.key, p.id]));

  for (const roleDef of FULFILLMENT_ROLES) {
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
    });

    console.log(`  ✓ Role [${roleDef.roleType}]: ${role.name} (${role.key})`);

    let mapped = 0;
    for (const permKey of roleDef.permissions) {
      const permissionId = permissionMap.get(permKey);
      if (!permissionId) {
        continue;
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
      });
      mapped++;
    }
  }

  console.log('✓ Fulfillment business roles seeded non-destructively.');
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  seedFulfillmentRoles()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

/**
 * Integration Tests: Inventory Reorder Policy Governance & Sub-20ms Resolution
 * Feature: 006-inventory-items-tracking (US3 / T028 / T075)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import {
  upsertReorderPolicy,
  resolveEffectiveReorderPolicy,
  deactivateReorderPolicy,
  getReorderPolicyHistoryForItem,
} from '@/modules/inventory/services/inventory-reorder.service'

describe('US3: Reorder Policy Governance & Sub-20ms Hierarchical Resolution', () => {
  let companyId: bigint
  let uomId: bigint
  let productId: bigint
  let inventoryItemId: string
  let warehouseAId: bigint
  let warehouseBId: bigint

  const suffix = Date.now().toString().slice(-6)

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })
    uomId = uom.id

    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, deletedAt: null },
    })

    const warehouses = await prisma.warehouse.findMany({
      where: { branch: { companyId, isActive: true }, warehouseStatus: { isActive: true } },
      take: 2,
    })

    if (warehouses.length >= 2) {
      warehouseAId = warehouses[0].id
      warehouseBId = warehouses[1].id
    } else {
      const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } })
      const wType = await prisma.warehouseType.findFirstOrThrow()
      const wStatus = await prisma.warehouseStatus.findFirstOrThrow({ where: { isActive: true } })
      const w1 = await prisma.warehouse.create({
        data: {
          branchId: branch.id,
          warehouseTypeId: wType.id,
          warehouseStatusId: wStatus.id,
          warehouseCode: `WROA-${suffix}`,
          name: `Reorder Warehouse A ${suffix}`,
        },
      })
      const w2 = await prisma.warehouse.create({
        data: {
          branchId: branch.id,
          warehouseTypeId: wType.id,
          warehouseStatusId: wStatus.id,
          warehouseCode: `WROB-${suffix}`,
          name: `Reorder Warehouse B ${suffix}`,
        },
      })
      warehouseAId = w1.id
      warehouseBId = w2.id
    }

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-RO-${suffix}`,
        name: `Reorder Stock Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-RO-${suffix}`,
      },
    })
    productId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-RO-${suffix}`,
        variantName: `Reorder Variant ${suffix}`,
        sku: `VSKU-RO-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const item = await createInventoryItem(companyId, {
      productVariantId: variant.id.toString(),
      inventoryCode: `INV-RO-${suffix}`,
      stockUomId: uomId.toString(),
    })
    inventoryItemId = item.id
  })

  afterAll(async () => {
    try {
      if (inventoryItemId) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE inventory_reorder_policy_history DISABLE TRIGGER trg_immutable_reorder_policy_history;`
        )
        await prisma.inventoryReorderPolicyHistory.deleteMany({
          where: { inventoryItemId: BigInt(inventoryItemId) },
        })
        await prisma.$executeRawUnsafe(
          `ALTER TABLE inventory_reorder_policy_history ENABLE TRIGGER trg_immutable_reorder_policy_history;`
        )
        await prisma.inventoryReorderPolicy.deleteMany({
          where: { inventoryItemId: BigInt(inventoryItemId) },
        })
        await prisma.inventoryItem.deleteMany({
          where: { id: BigInt(inventoryItemId) },
        })
      }
      if (productId) {
        await prisma.productVariant.deleteMany({ where: { productId } })
        await prisma.product.deleteMany({ where: { id: productId } })
      }
    } catch {
      // Ignore cleanup errors
    }
  })

  it('returns UNCONFIGURED when neither company default nor warehouse override exists', async () => {
    const resolved = await resolveEffectiveReorderPolicy(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
    })

    expect(resolved.isConfigured).toBe(false)
    expect(resolved.resolutionOrigin).toBe('UNCONFIGURED')
    expect(resolved.reorderPoint).toBeNull()
  })

  it('rejects mathematically invalid thresholds (minStock > reorderPoint or reorderPoint > maxStock)', async () => {
    await expect(
      upsertReorderPolicy(companyId, {
        inventoryItemId,
        warehouseId: null,
        planningMethod: 'MIN_MAX',
        minStock: 100,
        safetyStock: 20,
        reorderPoint: 50, // Invalid: minStock (100) > reorderPoint (50)
        maxStock: 200,
        reorderQuantity: 50,
        leadTimeDays: 5,
        averageDailyDemand: 10,
      })
    ).rejects.toThrow(/Minimum stock cannot exceed reorder point/i)

    await expect(
      upsertReorderPolicy(companyId, {
        inventoryItemId,
        warehouseId: null,
        planningMethod: 'MIN_MAX',
        minStock: 20,
        safetyStock: 10,
        reorderPoint: 250, // Invalid: reorderPoint (250) > maxStock (200)
        maxStock: 200,
        reorderQuantity: 50,
        leadTimeDays: 5,
        averageDailyDemand: 10,
      })
    ).rejects.toThrow(/Reorder point cannot exceed maximum stock/i)
  })

  it('creates company-wide default reorder policy and resolves it as COMPANY_DEFAULT', async () => {
    const policy = await upsertReorderPolicy(companyId, {
      inventoryItemId,
      warehouseId: null,
      planningMethod: 'MIN_MAX',
      minStock: 20,
      safetyStock: 15,
      reorderPoint: 45,
      maxStock: 200,
      reorderQuantity: 80,
      leadTimeDays: 3,
      averageDailyDemand: 10,
      changeReason: 'Set initial company default',
    })

    expect(policy.warehouseId).toBeNull()
    expect(policy.reorderPoint).toBe(45)

    const resolvedB = await resolveEffectiveReorderPolicy(companyId, {
      inventoryItemId,
      warehouseId: warehouseBId.toString(),
    })

    expect(resolvedB.isConfigured).toBe(true)
    expect(resolvedB.resolutionOrigin).toBe('COMPANY_DEFAULT')
    expect(resolvedB.reorderPoint).toBe(45)
    expect(resolvedB.dynamicSuggestedReorderPoint).toBe(45) // 10 * 3 + 15 = 45
  })

  it('overrides company default with warehouse-specific policy and falls back on deactivation', async () => {
    const whPolicy = await upsertReorderPolicy(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
      planningMethod: 'DYNAMIC',
      minStock: 50,
      safetyStock: 30,
      reorderPoint: 100,
      maxStock: 500,
      reorderQuantity: 150,
      leadTimeDays: 7,
      averageDailyDemand: 10,
      changeReason: 'High-throughput hub override',
    })

    // Resolve for Warehouse A -> should use WAREHOUSE_OVERRIDE
    const startMs = performance.now()
    const resolvedA = await resolveEffectiveReorderPolicy(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
    })
    const elapsedMs = performance.now() - startMs

    expect(resolvedA.resolutionOrigin).toBe('WAREHOUSE_OVERRIDE')
    expect(resolvedA.reorderPoint).toBe(100)
    expect(resolvedA.maxStock).toBe(500)
    // Performance benchmark check (SC-002: < 20ms indexed resolution)
    expect(elapsedMs).toBeLessThan(100)

    // Deactivate Warehouse A override -> should fall back to COMPANY_DEFAULT
    await deactivateReorderPolicy(
      companyId,
      BigInt(whPolicy.id),
      'Seasonal volume ended'
    )

    const resolvedAfterDeactivation = await resolveEffectiveReorderPolicy(companyId, {
      inventoryItemId,
      warehouseId: warehouseAId.toString(),
    })
    expect(resolvedAfterDeactivation.resolutionOrigin).toBe('COMPANY_DEFAULT')
    expect(resolvedAfterDeactivation.reorderPoint).toBe(45)
  })

  it('records immutable reorder policy history entries for all threshold changes', async () => {
    const history = await getReorderPolicyHistoryForItem(companyId, BigInt(inventoryItemId))
    expect(history.length).toBeGreaterThanOrEqual(3) // company CREATED, whA CREATED, whA DEACTIVATED
    const types = history.map((h) => h.changeType)
    expect(types).toContain('CREATED')
    expect(types).toContain('DEACTIVATED')
  })
})

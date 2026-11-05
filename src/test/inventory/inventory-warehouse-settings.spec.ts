/**
 * Unit & Integration Tests: Multi-Warehouse Operational Capability & Default Assignment (User Story 2)
 * Feature: 006-inventory-items-tracking
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import {
  assignWarehouseToItem,
  updateWarehouseCapabilities,
  setDefaultWarehouseForItem,
  getWarehouseSettingsForItem,
} from '@/modules/inventory/services/inventory-warehouse.service'

describe('User Story 2: Multi-Warehouse Operational Capability & Default Assignment', () => {
  let companyId: bigint
  let uomId: bigint
  let productId: bigint
  let inventoryItemId: string
  let warehouse1Id: bigint
  let warehouse2Id: bigint
  let branch2Id: bigint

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
      warehouse1Id = warehouses[0].id
      warehouse2Id = warehouses[1].id
      branch2Id = warehouses[1].branchId
    } else {
      const branch = await prisma.branch.findFirstOrThrow({ where: { companyId } })
      const wType = await prisma.warehouseType.findFirstOrThrow()
      const wStatus = await prisma.warehouseStatus.findFirstOrThrow({ where: { isActive: true } })
      const w1 = await prisma.warehouse.create({
        data: {
          branchId: branch.id,
          warehouseTypeId: wType.id,
          warehouseStatusId: wStatus.id,
          warehouseCode: `WH1-${suffix}`,
          name: `Test Warehouse 1 ${suffix}`,
        },
      })
      const w2 = await prisma.warehouse.create({
        data: {
          branchId: branch.id,
          warehouseTypeId: wType.id,
          warehouseStatusId: wStatus.id,
          warehouseCode: `WH2-${suffix}`,
          name: `Test Warehouse 2 ${suffix}`,
        },
      })
      warehouse1Id = w1.id
      warehouse2Id = w2.id
      branch2Id = branch.id
    }

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-WH-${suffix}`,
        name: `Warehouse Test Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-WH-${suffix}`,
      },
    })
    productId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-WH-${suffix}`,
        variantName: `Warehouse Variant ${suffix}`,
        sku: `VSKU-WH-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const item = await createInventoryItem(companyId, {
      productVariantId: variant.id.toString(),
      inventoryCode: `INV-WH-${suffix}`,
      stockUomId: uomId.toString(),
    })
    inventoryItemId = item.id
  })

  afterAll(async () => {
    try {
      await prisma.inventoryItem.deleteMany({ where: { id: BigInt(inventoryItemId) } })
      await prisma.product.deleteMany({ where: { id: productId } })
    } catch {
      // ignore cleanup
    }
  })

  it('assigns an inventory item to two warehouses and designates one as default', async () => {
    const a1 = await assignWarehouseToItem(companyId, {
      inventoryItemId,
      warehouseId: warehouse1Id.toString(),
      isDefault: true,
      isReceivingAllowed: true,
      isIssuingAllowed: true,
      isTransferAllowed: true,
      isPurchasingAllowed: true,
    })
    expect(a1.isDefault).toBe(true)

    const a2 = await assignWarehouseToItem(companyId, {
      inventoryItemId,
      warehouseId: warehouse2Id.toString(),
      isDefault: false,
      isReceivingAllowed: true,
      isIssuingAllowed: true,
      isTransferAllowed: true,
      isPurchasingAllowed: false,
    })
    expect(a2.isDefault).toBe(false)
    expect(a2.isPurchasingAllowed).toBe(false)
  })

  it('atomically switches default warehouse and clears previous default', async () => {
    const promoted = await setDefaultWarehouseForItem(companyId, {
      inventoryItemId,
      warehouseId: warehouse2Id.toString(),
    })
    expect(promoted.isDefault).toBe(true)

    const allSettings = await getWarehouseSettingsForItem(companyId, BigInt(inventoryItemId))
    const defaults = allSettings.filter((s) => s.isDefault)
    expect(defaults.length).toBe(1)
    expect(defaults[0].warehouseId).toBe(warehouse2Id.toString())
  })

  it('toggles warehouse operational capabilities independently', async () => {
    const allSettings = await getWarehouseSettingsForItem(companyId, BigInt(inventoryItemId))
    const target = allSettings.find((s) => s.warehouseId === warehouse1Id.toString())!

    const updated = await updateWarehouseCapabilities(companyId, {
      assignmentId: target.id,
      isPurchasingAllowed: false,
      isIssuingAllowed: false,
    })
    expect(updated.isPurchasingAllowed).toBe(false)
    expect(updated.isIssuingAllowed).toBe(false)
    expect(updated.isReceivingAllowed).toBe(true)
  })

  it('rejects cross-branch service assignment when no approved warehouse_service_branches record exists', async () => {
    const otherBranch = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-UNAUTH-${suffix}`,
        name: `Unauthorized Branch ${suffix}`,
        branchTypeId: 1,
      },
    })

    await expect(
      assignWarehouseToItem(companyId, {
        inventoryItemId,
        warehouseId: warehouse1Id.toString(),
        targetBranchId: otherBranch.id.toString(),
        isDefault: false,
        isReceivingAllowed: true,
        isIssuingAllowed: true,
        isTransferAllowed: true,
        isPurchasingAllowed: true,
      })
    ).rejects.toThrow(/approved service branch relationship/)

    await prisma.branch.delete({ where: { id: otherBranch.id } })
  })
})


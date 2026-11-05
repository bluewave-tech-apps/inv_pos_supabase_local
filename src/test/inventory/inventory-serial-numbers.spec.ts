/**
 * Integration Tests: Serial Number Registration & Enterprise-Wide Uniqueness
 * Feature: 006-inventory-items-tracking (US6 / T050)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import { createBatch } from '@/modules/inventory/services/inventory-batch.service'
import {
  registerSerialNumbers,
  transitionSerialStatus,
  lookupSerialNumber,
  getSerialNumbers,
} from '@/modules/inventory/services/inventory-serial.service'

describe('US6: Serial Number Registration & Enterprise-Wide Uniqueness', () => {
  let companyId: bigint
  let uomId: bigint
  let productId: bigint
  let itemAId: string
  let itemBId: string
  let batchAId: string
  let batchBId: string

  const suffix = Date.now().toString().slice(-6)

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })
    uomId = uom.id

    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId, deletedAt: null },
    })

    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SN-${suffix}`,
        name: `Serial Tracked Product ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-SN-${suffix}`,
      },
    })
    productId = product.id

    const variantA = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VARA-SN-${suffix}`,
        variantName: `Serial Variant A ${suffix}`,
        sku: `VSKUA-SN-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const variantB = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VARB-SN-${suffix}`,
        variantName: `Serial Variant B ${suffix}`,
        sku: `VSKUB-SN-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const itemA = await createInventoryItem(companyId, {
      productVariantId: variantA.id.toString(),
      inventoryCode: `INVA-SN-${suffix}`,
      stockUomId: uomId.toString(),
      trackingPolicy: {
        isBatchTracked: true,
        isSerialTracked: true,
        isExpiryTracked: false,
        issueStrategy: 'FIFO',
      },
    })
    itemAId = itemA.id

    const itemB = await createInventoryItem(companyId, {
      productVariantId: variantB.id.toString(),
      inventoryCode: `INVB-SN-${suffix}`,
      stockUomId: uomId.toString(),
      trackingPolicy: {
        isBatchTracked: true,
        isSerialTracked: true,
        isExpiryTracked: false,
        issueStrategy: 'FIFO',
      },
    })
    itemBId = itemB.id

    const batchA = await createBatch(companyId, {
      inventoryItemId: itemAId,
      batchNumber: `LOTA-SN-${suffix}`,
    })
    batchAId = batchA.id

    const batchB = await createBatch(companyId, {
      inventoryItemId: itemBId,
      batchNumber: `LOTB-SN-${suffix}`,
    })
    batchBId = batchB.id
  })

  afterAll(async () => {
    try {
      const ids = [itemAId, itemBId].filter(Boolean).map((id) => BigInt(id))
      if (ids.length > 0) {
        await prisma.inventorySerialNumber.deleteMany({
          where: { inventoryItemId: { in: ids } },
        })
        await prisma.inventoryBatch.deleteMany({
          where: { inventoryItemId: { in: ids } },
        })
        await prisma.inventoryItem.deleteMany({
          where: { id: { in: ids } },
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

  it('registers serial numbers and rejects batch parent mismatch', async () => {
    // Attempt to register serials for Item A with Item B's batch -> should fail
    await expect(
      registerSerialNumbers(companyId, {
        inventoryItemId: itemAId,
        batchId: batchBId,
        serialNumbers: [`SN-MIS-${suffix}`],
        initialStatus: 'IN_STOCK',
      })
    ).rejects.toThrow(/Batch does not belong to the specified inventory item/i)

    // Register 2 valid serial numbers for Item A under Batch A
    const created = await registerSerialNumbers(companyId, {
      inventoryItemId: itemAId,
      batchId: batchAId,
      serialNumbers: [`SN-001-${suffix}`, `SN-002-${suffix}`],
      initialStatus: 'IN_STOCK',
      warrantyStartDate: '2026-01-01',
      warrantyEndDate: '2028-01-01',
    })

    expect(created.length).toBe(2)
    expect(created[0].status).toBe('IN_STOCK')
    expect(created[0].isAvailableForIssue).toBe(true)
  })

  it('enforces enterprise-wide serial uniqueness across different variants/items in the same company', async () => {
    // Attempt to register SN-001 on Item B (different variant, same company) -> must fail!
    await expect(
      registerSerialNumbers(companyId, {
        inventoryItemId: itemBId,
        batchId: batchBId,
        serialNumbers: [`SN-001-${suffix}`],
        initialStatus: 'REGISTERED',
      })
    ).rejects.toThrow(/enterprise-wide uniqueness violation/i)
  })

  it('enforces 6-stage serial lifecycle transitions and blocks re-issuing an ISSUED serial', async () => {
    const found = await lookupSerialNumber(companyId, `SN-001-${suffix}`)
    expect(found).not.toBeNull()
    const serialId = found!.id

    // IN_STOCK -> RESERVED
    const reserved = await transitionSerialStatus(companyId, {
      serialNumberId: serialId,
      targetStatus: 'RESERVED',
      issuedToOrderReference: 'SO-2026-900',
    })
    expect(reserved.status).toBe('RESERVED')
    expect(reserved.isAvailableForIssue).toBe(false)

    // RESERVED -> ISSUED
    const issued = await transitionSerialStatus(companyId, {
      serialNumberId: serialId,
      targetStatus: 'ISSUED',
      issuedToOrderReference: 'SO-2026-900',
    })
    expect(issued.status).toBe('ISSUED')
    expect(issued.issuedAt).not.toBeNull()

    // Attempt to issue again or reserve while ISSUED -> must fail!
    await expect(
      transitionSerialStatus(companyId, {
        serialNumberId: serialId,
        targetStatus: 'RESERVED',
      })
    ).rejects.toThrow(/Invalid serial lifecycle transition/i)

    // ISSUED -> RETURNED -> DEFECTIVE
    const returned = await transitionSerialStatus(companyId, {
      serialNumberId: serialId,
      targetStatus: 'RETURNED',
      notes: 'Customer RMA return',
    })
    expect(returned.status).toBe('RETURNED')

    const defective = await transitionSerialStatus(companyId, {
      serialNumberId: serialId,
      targetStatus: 'DEFECTIVE',
      notes: 'Failed bench diagnostic',
    })
    expect(defective.status).toBe('DEFECTIVE')

    const list = await getSerialNumbers(companyId, { inventoryItemId: itemAId })
    expect(list.length).toBe(2)
  })
})


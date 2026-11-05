/**
 * Integration Tests: Batch/Lot Tracking, Shelf-Life & Strategic Issue Governance
 * Feature: 006-inventory-items-tracking (US5 / T042)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import {
  updateTrackingPolicy,
  createBatch,
  updateBatchStatus,
  getAvailableBatchesForIssue,
  getBatches,
} from '@/modules/inventory/services/inventory-batch.service'

describe('US5: Batch/Lot Tracking, Shelf-Life & Strategic Issue Governance', () => {
  let companyId: bigint
  let uomId: bigint
  let productId: bigint
  let inventoryItemId: string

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
        productCode: `PRD-BT-${suffix}`,
        name: `Batch Tracked Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-BT-${suffix}`,
      },
    })
    productId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-BT-${suffix}`,
        variantName: `Batch Variant ${suffix}`,
        sku: `VSKU-BT-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const item = await createInventoryItem(companyId, {
      productVariantId: variant.id.toString(),
      inventoryCode: `INV-BT-${suffix}`,
      stockUomId: uomId.toString(),
    })
    inventoryItemId = item.id
  })

  afterAll(async () => {
    try {
      if (inventoryItemId) {
        await prisma.inventoryBatch.deleteMany({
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

  it('rejects FEFO issue strategy when batch tracking or expiry tracking is disabled', async () => {
    await expect(
      updateTrackingPolicy(companyId, {
        inventoryItemId,
        isBatchTracked: true,
        isSerialTracked: false,
        isExpiryTracked: false, // Missing expiry tracking!
        isMfgDateTracked: true,
        issueStrategy: 'FEFO',
        minShelfLifeDays: 10,
        requireSupplierBatch: false,
      })
    ).rejects.toThrow(/FEFO issue strategy requires both batch tracking and expiry tracking/i)
  })

  it('enables FEFO tracking policy when both batch and expiry tracking are enabled', async () => {
    const policy = await updateTrackingPolicy(companyId, {
      inventoryItemId,
      isBatchTracked: true,
      isSerialTracked: false,
      isExpiryTracked: true,
      isMfgDateTracked: true,
      issueStrategy: 'FEFO',
      minShelfLifeDays: 0,
      requireSupplierBatch: false,
    })

    expect(policy.isBatchTracked).toBe(true)
    expect(policy.isExpiryTracked).toBe(true)
    expect(policy.issueStrategy).toBe('FEFO')
  })

  it('rejects batch creation if expiryDate is earlier than manufactureDate', async () => {
    await expect(
      createBatch(companyId, {
        inventoryItemId,
        batchNumber: `LOT-BAD-${suffix}`,
        manufactureDate: '2026-06-01',
        expiryDate: '2026-01-01', // Earlier than manufactureDate!
      })
    ).rejects.toThrow(/Expiration date must be on or after manufacture date/i)
  })

  it('registers batches, enforces FEFO ordering, and blocks EXPIRED or RECALLED batches from issuance', async () => {
    // Batch 1: Expires later (2028-12-31)
    const lotLate = await createBatch(companyId, {
      inventoryItemId,
      batchNumber: `LOT-2028-${suffix}`,
      supplierBatchNumber: `SUP-28-${suffix}`,
      manufactureDate: '2026-01-01',
      expiryDate: '2028-12-31',
    })

    // Batch 2: Expires sooner (2027-06-30) -> Should be picked FIRST under FEFO
    const lotSoon = await createBatch(companyId, {
      inventoryItemId,
      batchNumber: `LOT-2027-${suffix}`,
      supplierBatchNumber: `SUP-27-${suffix}`,
      manufactureDate: '2026-01-01',
      expiryDate: '2027-06-30',
    })

    // Batch 3: Already expired (2024-01-01) -> Automatically marked EXPIRED and blocked
    const lotExpired = await createBatch(companyId, {
      inventoryItemId,
      batchNumber: `LOT-EXP-${suffix}`,
      manufactureDate: '2023-01-01',
      expiryDate: '2024-01-01',
    })
    expect(lotExpired.status).toBe('EXPIRED')
    expect(lotExpired.isIssuable).toBe(false)

    // Check FEFO issue candidates: LOT-2027 first, LOT-2028 second, LOT-EXP excluded
    const issuableBeforeRecall = await getAvailableBatchesForIssue(
      companyId,
      BigInt(inventoryItemId)
    )
    expect(issuableBeforeRecall.map((b) => b.batchNumber)).toEqual([
      lotSoon.batchNumber,
      lotLate.batchNumber,
    ])

    // Transition LOT-2027 to RECALLED
    const recalled = await updateBatchStatus(companyId, {
      batchId: lotSoon.id,
      status: 'RECALLED',
      quarantineReason: 'Manufacturer quality advisory recall',
    })
    expect(recalled.status).toBe('RECALLED')
    expect(recalled.isIssuable).toBe(false)

    // Verify RECALLED lot is now excluded from available batches for issue
    const issuableAfterRecall = await getAvailableBatchesForIssue(
      companyId,
      BigInt(inventoryItemId)
    )
    expect(issuableAfterRecall.map((b) => b.batchNumber)).toEqual([lotLate.batchNumber])

    // Verify getBatches returns all 3 batches
    const allBatches = await getBatches(companyId, { inventoryItemId })
    expect(allBatches.length).toBe(3)
  })
})


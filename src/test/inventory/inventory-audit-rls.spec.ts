/**
 * Integration Tests: Immutable Audit Trails & ABAC / Multitenant Isolation
 * Feature: 006-inventory-items-tracking (US8 / T064)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem, updateInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import { recordInventoryAuditLog } from '@/modules/inventory/services/inventory-audit.service'
import { queryInventoryAuditLogs } from '@/modules/inventory/services/inventory-audit-query.service'

describe('US8: Immutable Audit Trails & Multi-Tenant Scoping', () => {
  let companyAId: bigint
  let companyBId: bigint
  let uomId: bigint
  let productAId: bigint
  let variantAId: bigint
  let itemAId: string
  let auditLogRecordId: bigint

  const suffix = Date.now().toString().slice(-6)

  beforeAll(async () => {
    const existingCompanies = await prisma.company.findMany({
      where: { isActive: true },
      take: 2,
    })

    if (existingCompanies.length >= 2) {
      companyAId = existingCompanies[0].id
      companyBId = existingCompanies[1].id
    } else {
      const country = await prisma.country.findFirstOrThrow()
      const currency = await prisma.currency.findFirstOrThrow()
      const compA = await prisma.company.create({
        data: {
          code: `CA-${suffix}`,
          legalName: `Audit Corp A ${suffix}`,
          commercialName: `Audit Corp A`,
          countryId: country.id,
          defaultCurrencyId: currency.id,
        },
      })
      const compB = await prisma.company.create({
        data: {
          code: `CB-${suffix}`,
          legalName: `Audit Corp B ${suffix}`,
          commercialName: `Audit Corp B`,
          countryId: country.id,
          defaultCurrencyId: currency.id,
        },
      })
      companyAId = compA.id
      companyBId = compB.id
    }

    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })
    uomId = uom.id

    const cat = await prisma.productCategory.findFirstOrThrow({
      where: { companyId: companyAId, deletedAt: null },
    })

    const product = await prisma.product.create({
      data: {
        companyId: companyAId,
        productCode: `PRD-AU-${suffix}`,
        name: `Audit Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-AU-${suffix}`,
      },
    })
    productAId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId: companyAId,
        variantCode: `VAR-AU-${suffix}`,
        variantName: `Audit Variant ${suffix}`,
        sku: `VSKU-AU-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })
    variantAId = variant.id

    const item = await createInventoryItem(companyAId, {
      productVariantId: variant.id.toString(),
      inventoryCode: `INV-AU-${suffix}`,
      stockUomId: uomId.toString(),
    })
    itemAId = item.id
  })

  afterAll(async () => {
    try {
      // Temporarily disable trigger for test suite cleanup
      await prisma.$executeRawUnsafe(
        `ALTER TABLE inventory_item_audit_logs DISABLE TRIGGER trg_immutable_inventory_audit_logs;`
      )
      await prisma.inventoryItemAuditLog.deleteMany({
        where: { companyId: { in: [companyAId, companyBId] } },
      })
      await prisma.$executeRawUnsafe(
        `ALTER TABLE inventory_item_audit_logs ENABLE TRIGGER trg_immutable_inventory_audit_logs;`
      )

      if (itemAId) {
        await prisma.inventoryItem.deleteMany({ where: { id: BigInt(itemAId) } })
      }
      if (productAId) {
        await prisma.productVariant.deleteMany({ where: { productId: productAId } })
        await prisma.product.deleteMany({ where: { id: productAId } })
      }
    } catch {
      // Ignore cleanup errors
    }
  })

  it('records audit log entries with before and after snapshots upon inventory updates', async () => {
    // Perform update on item
    await updateInventoryItem(companyAId, {
      id: itemAId,
      description: 'Updated description for audit test',
      changeReason: 'Quality review reclassification',
    })

    const auditResults = await queryInventoryAuditLogs(companyAId, {
      entityType: 'InventoryItem',
      entityId: itemAId,
    })

    expect(auditResults.logs.length).toBeGreaterThanOrEqual(1)
    const updateLog = auditResults.logs.find((l) => l.action === 'UPDATE')
    expect(updateLog).toBeDefined()
    expect(updateLog?.newData).toHaveProperty('description', 'Updated description for audit test')
    expect(updateLog?.changeReason).toBe('Quality review reclassification')

    auditLogRecordId = BigInt(auditResults.logs[0].id)
  })

  it('strictly blocks UPDATE and DELETE operations on inventory_item_audit_logs via trigger', async () => {
    // Attempt to UPDATE an audit record -> must be blocked by PostgreSQL trigger
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE inventory_item_audit_logs SET action = 'TAMPERED' WHERE id = ${auditLogRecordId}`
      )
    ).rejects.toThrow(/immutable and cannot be modified or deleted/i)

    // Attempt to DELETE an audit record -> must be blocked by PostgreSQL trigger
    await expect(
      prisma.$executeRawUnsafe(
        `DELETE FROM inventory_item_audit_logs WHERE id = ${auditLogRecordId}`
      )
    ).rejects.toThrow(/immutable and cannot be modified or deleted/i)
  })

  it('enforces company-level isolation so Company B cannot read Company A audit logs', async () => {
    // Record an audit log for Company B
    await recordInventoryAuditLog({
      companyId: companyBId,
      entityType: 'InventoryItem',
      entityId: '999999',
      action: 'CREATE',
      previousData: null,
      newData: { test: 'Company B item' },
      changeReason: 'Tenant B action',
    })

    // Company A queries audit logs -> should only see Company A's records
    const logsA = await queryInventoryAuditLogs(companyAId)
    const companyIdsInA = logsA.logs.map((l) => l.companyId)
    expect(companyIdsInA.every((cId) => cId === companyAId.toString())).toBe(true)

    // Company B queries audit logs -> should only see Company B's records
    const logsB = await queryInventoryAuditLogs(companyBId)
    const companyIdsInB = logsB.logs.map((l) => l.companyId)
    expect(companyIdsInB.every((cId) => cId === companyBId.toString())).toBe(true)
  })
})

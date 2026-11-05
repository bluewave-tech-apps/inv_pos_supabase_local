/**
 * Integration Tests: Digital Document Attachments & Storage Compliance
 * Feature: 006-inventory-items-tracking (US7 / T057)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { createInventoryItem } from '@/modules/inventory/services/inventory-items.service'
import {
  attachItemDocumentMetadata,
  getItemDocuments,
  deleteItemDocument,
} from '@/modules/inventory/services/inventory-documents.service'

describe('US7: Digital Document Attachments & Storage Compliance', () => {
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
        productCode: `PRD-DOC-${suffix}`,
        name: `Document Test Item ${suffix}`,
        categoryId: cat.id,
        productType: 'STOCKABLE',
        status: 'ACTIVE',
        baseUomId: uomId,
        primarySku: `SKU-DOC-${suffix}`,
      },
    })
    productId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        companyId,
        variantCode: `VAR-DOC-${suffix}`,
        variantName: `Doc Variant ${suffix}`,
        sku: `VSKU-DOC-${suffix}`,
        baseUomId: uomId,
        isActive: true,
      },
    })

    const item = await createInventoryItem(companyId, {
      productVariantId: variant.id.toString(),
      inventoryCode: `INV-DOC-${suffix}`,
      stockUomId: uomId.toString(),
    })
    inventoryItemId = item.id
  })

  afterAll(async () => {
    try {
      if (inventoryItemId) {
        await prisma.inventoryItemDocument.deleteMany({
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

  it('rejects documents with zero or negative file size or missing title', async () => {
    await expect(
      attachItemDocumentMetadata(companyId, {
        inventoryItemId,
        documentCategory: 'MSDS',
        title: 'M', // Too short (< 2 chars)
        fileName: 'safety-sheet.pdf',
        filePath: `${companyId}/${inventoryItemId}/safety-sheet.pdf`,
        fileSizeBytes: 1024,
        mimeType: 'application/pdf',
      })
    ).rejects.toThrow()

    await expect(
      attachItemDocumentMetadata(companyId, {
        inventoryItemId,
        documentCategory: 'MSDS',
        title: 'Material Safety Data Sheet',
        fileName: 'safety-sheet.pdf',
        filePath: `${companyId}/${inventoryItemId}/safety-sheet.pdf`,
        fileSizeBytes: 0, // Invalid size
        mimeType: 'application/pdf',
      })
    ).rejects.toThrow(/File size must be positive/i)
  })

  it('attaches compliance documents and detects expired documents correctly', async () => {
    // 1. Valid non-expired certificate
    const validCert = await attachItemDocumentMetadata(companyId, {
      inventoryItemId,
      documentCategory: 'COMPLIANCE_CERTIFICATE',
      title: 'ISO-9001 Compliance Certificate',
      fileName: 'iso-9001.pdf',
      filePath: `${companyId}/${inventoryItemId}/iso-9001.pdf`,
      fileSizeBytes: 204800,
      mimeType: 'application/pdf',
      expirationDate: '2030-12-31',
    })
    expect(validCert.isExpired).toBe(false)
    expect(validCert.documentCategory).toBe('COMPLIANCE_CERTIFICATE')

    // 2. Expired MSDS document
    const expiredMsds = await attachItemDocumentMetadata(companyId, {
      inventoryItemId,
      documentCategory: 'MSDS',
      title: 'Expired Chemical Handling Safety Sheet',
      fileName: 'msds-2022.pdf',
      filePath: `${companyId}/${inventoryItemId}/msds-2022.pdf`,
      fileSizeBytes: 102400,
      mimeType: 'application/pdf',
      expirationDate: '2023-01-01',
    })
    expect(expiredMsds.isExpired).toBe(true)

    // Verify list
    const docs = await getItemDocuments(companyId, BigInt(inventoryItemId))
    expect(docs.length).toBe(2)

    // Delete expired document
    const delResult = await deleteItemDocument(companyId, {
      documentId: expiredMsds.id,
      changeReason: 'Superceded by updated revision',
    })
    expect(delResult.success).toBe(true)

    const remainingDocs = await getItemDocuments(companyId, BigInt(inventoryItemId))
    expect(remainingDocs.length).toBe(1)
    expect(remainingDocs[0].id).toBe(validCert.id)
  })
})

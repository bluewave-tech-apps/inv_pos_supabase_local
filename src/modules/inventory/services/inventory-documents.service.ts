/**
 * Inventory Documents & Compliance Attachments Service
 * Feature: 006-inventory-items-tracking (US7 / T059)
 */

import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { prisma } from '@/lib/db/prisma'
import {
  AttachItemDocumentMetadataSchema,
  GetDocumentDownloadUrlSchema,
  DeleteItemDocumentSchema,
  type AttachItemDocumentMetadataInput,
  type GetDocumentDownloadUrlInput,
  type DeleteItemDocumentInput,
} from '../schemas/inventory-documents.schema'
import type { InventoryItemDocumentDto } from '../types/inventory-documents.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

const INVENTORY_DOCUMENTS_BUCKET = 'inventory-documents'

export function assertCompanyScopedFilePath(companyId: bigint, filePath: string): string {
  const normalizedPath = filePath.trim()
  if (
    !normalizedPath ||
    normalizedPath.includes('..') ||
    normalizedPath.includes('\\') ||
    normalizedPath.startsWith('/') ||
    /[\x00-\x1f\x7f]/.test(normalizedPath)
  ) {
    throw new Error('Invalid document file path')
  }
  const expectedPrefix = `${companyId.toString()}/`
  if (!normalizedPath.startsWith(expectedPrefix)) {
    throw new Error('FORBIDDEN: Document storage path must be scoped to your company')
  }
  return normalizedPath
}

function toDateStr(d: Date | null | undefined): string | null {
  if (!d) return null
  return d.toISOString().split('T')[0]
}

function mapDocRow(row: {
  id: bigint
  inventoryItemId: bigint
  documentCategory: any
  title: string
  fileName: string
  filePath: string
  fileSizeBytes: bigint
  mimeType: string
  expirationDate: Date | null
  createdAt: Date
  updatedAt: Date
  uploadedByEmployee?: { firstName: string; lastName: string } | null
}): InventoryItemDocumentDto {
  const now = new Date()
  now.setUTCHours(0, 0, 0, 0)
  const isExpired = row.expirationDate !== null && row.expirationDate < now

  return {
    id: row.id.toString(),
    inventoryItemId: row.inventoryItemId.toString(),
    documentCategory: row.documentCategory,
    title: row.title,
    fileName: row.fileName,
    filePath: row.filePath,
    fileSizeBytes: Number(row.fileSizeBytes),
    mimeType: row.mimeType,
    expirationDate: toDateStr(row.expirationDate),
    isExpired,
    uploadedByEmployeeName: row.uploadedByEmployee
      ? `${row.uploadedByEmployee.firstName} ${row.uploadedByEmployee.lastName}`.trim()
      : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export async function getItemDocuments(
  companyId: bigint,
  inventoryItemId: bigint
): Promise<InventoryItemDocumentDto[]> {
  const rows = await prisma.inventoryItemDocument.findMany({
    where: {
      companyId,
      inventoryItemId,
    },
    include: {
      uploadedByEmployee: { select: { firstName: true, lastName: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  })

  return rows.map(mapDocRow)
}

export async function attachItemDocumentMetadata(
  companyId: bigint,
  rawInput: AttachItemDocumentMetadataInput,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemDocumentDto> {
  const input = AttachItemDocumentMetadataSchema.parse(rawInput)
  const normalizedPath = assertCompanyScopedFilePath(companyId, input.filePath)
  const inventoryItemId = BigInt(input.inventoryItemId)

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.findFirst({
      where: { id: inventoryItemId, companyId },
    })
    if (!item) {
      throw new Error('Inventory item not found in company')
    }

    const expDate = input.expirationDate ? new Date(input.expirationDate) : null

    const doc = await tx.inventoryItemDocument.create({
      data: {
        companyId,
        inventoryItemId,
        documentCategory: input.documentCategory,
        title: input.title,
        fileName: input.fileName,
        filePath: normalizedPath,
        fileSizeBytes: BigInt(input.fileSizeBytes),
        mimeType: input.mimeType,
        expirationDate: expDate,
        uploadedByEmployeeId: actorEmployeeId ?? null,
      },
      include: {
        uploadedByEmployee: { select: { firstName: true, lastName: true } },
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'Document',
        entityId: doc.id,
        action: 'CREATE',
        previousData: null,
        newData: {
          inventoryItemId: inventoryItemId.toString(),
          category: doc.documentCategory,
          title: doc.title,
          fileName: doc.fileName,
          filePath: doc.filePath,
        },
        actorEmployeeId,
        changeReason: `Attached compliance document '${doc.title}' (${doc.documentCategory})`,
      },
      tx
    )

    return doc
  })

  return mapDocRow(created)
}

export async function deleteItemDocument(
  companyId: bigint,
  rawInput: DeleteItemDocumentInput,
  actorEmployeeId?: bigint | null
): Promise<{ success: boolean }> {
  const input = DeleteItemDocumentSchema.parse(rawInput)
  const docId = BigInt(input.documentId)

  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItemDocument.findFirst({
      where: { id: docId, companyId },
    })
    if (!existing) {
      throw new Error('Document not found in company')
    }

    // Try deleting from Supabase Storage if configured
    try {
      const safeFilePath = assertCompanyScopedFilePath(companyId, existing.filePath)
      const admin = getSupabaseAdmin()
      await admin.storage.from(INVENTORY_DOCUMENTS_BUCKET).remove([safeFilePath])
    } catch {
      // Non-fatal if storage file already removed, offline, or invalid legacy path
    }

    await tx.inventoryItemDocument.delete({
      where: { id: docId },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'Document',
        entityId: existing.id,
        action: 'STATUS_CHANGE',
        previousData: {
          title: existing.title,
          fileName: existing.fileName,
          filePath: existing.filePath,
        },
        newData: { deleted: true },
        actorEmployeeId,
        changeReason: input.changeReason ?? `Deleted document '${existing.title}'`,
      },
      tx
    )
  })

  return { success: true }
}

export async function generateDocumentDownloadUrl(
  companyId: bigint,
  rawInput: GetDocumentDownloadUrlInput
): Promise<{ downloadUrl: string; fileName: string }> {
  const input = GetDocumentDownloadUrlSchema.parse(rawInput)
  const docId = BigInt(input.documentId)

  const doc = await prisma.inventoryItemDocument.findFirst({
    where: { id: docId, companyId },
  })
  if (!doc) {
    throw new Error('Document not found in company')
  }

  const safeFilePath = assertCompanyScopedFilePath(companyId, doc.filePath)
  const safeTtlSeconds = Math.min(Math.max(Math.trunc(input.expiresInSeconds ?? 300), 10), 900)

  const admin = getSupabaseAdmin()
  const { data, error } = await admin.storage
    .from(INVENTORY_DOCUMENTS_BUCKET)
    .createSignedUrl(safeFilePath, safeTtlSeconds, {
      download: doc.fileName,
    })

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Failed to generate signed download URL')
  }

  return {
    downloadUrl: data.signedUrl,
    fileName: doc.fileName,
  }
}


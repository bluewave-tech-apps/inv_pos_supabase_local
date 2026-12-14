/**
 * Supplier Compliance Document Service
 * Feature: 009-supplier-management (US6: T063)
 * @module modules/suppliers/services/supplier-document.service
 */

import { prisma } from '@/lib/db/prisma'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import {
  type CreateSupplierDocumentInput,
  CreateSupplierDocumentSchema,
  type UploadSupplierDocumentFileInput,
  UploadSupplierDocumentFileSchema,
  type VerifySupplierDocumentInput,
  VerifySupplierDocumentSchema,
} from '../schemas/supplier-document.schema'
import {
  ComplianceStatus,
  type DocumentType,
  type DocumentVerificationStatus,
  type SupplierDocumentDTO,
} from '../types/supplier.types'
import { parseBigIntId } from '../utils/supplier-auth.server'
import { SupplierAuditService } from './supplier-audit.service'

export const SUPPLIER_DOCUMENTS_BUCKET = 'supplier-documents'

export function assertCompanyScopedFilePath(companyId: bigint, fileKey: string): string {
  const normalizedPath = fileKey.trim()
  const hasControlChar = Array.from(normalizedPath).some((ch) => {
    const code = ch.charCodeAt(0)
    return code <= 0x1f || code === 0x7f
  })
  if (
    !normalizedPath ||
    normalizedPath.includes('..') ||
    normalizedPath.includes('\\') ||
    normalizedPath.startsWith('/') ||
    hasControlChar
  ) {
    throw new Error('Invalid document storage path')
  }
  const expectedPrefix = `${companyId.toString()}/`
  if (!normalizedPath.startsWith(expectedPrefix)) {
    throw new Error('FORBIDDEN: Document storage path must be scoped to your company')
  }
  return normalizedPath
}

export interface ComplianceEvaluationInputDoc {
  expirationDate: Date | string | null
  verificationStatus: string
  isMandatory: boolean
}

export function computeSupplierComplianceSummary(
  docs: ComplianceEvaluationInputDoc[],
  now: Date = new Date(),
): {
  complianceStatus: ComplianceStatus
  hasExpiredMandatory: boolean
  expiredCount: number
  rejectedCount: number
  pendingCount: number
} {
  let hasExpiredMandatory = false
  let hasRejectedMandatory = false
  let hasUnverifiedMandatory = false
  let expiredCount = 0
  let rejectedCount = 0
  let pendingCount = 0

  for (const doc of docs) {
    const expDate = doc.expirationDate ? new Date(doc.expirationDate) : null
    const isExpired = doc.verificationStatus === 'EXPIRED' || (expDate !== null && expDate < now)

    if (isExpired) {
      expiredCount++
      if (doc.isMandatory) {
        hasExpiredMandatory = true
      }
      continue
    }

    if (doc.verificationStatus === 'REJECTED') {
      rejectedCount++
      if (doc.isMandatory) {
        hasRejectedMandatory = true
      }
      continue
    }

    if (doc.verificationStatus === 'PENDING') {
      pendingCount++
      if (doc.isMandatory) {
        hasUnverifiedMandatory = true
      }
    }
  }

  let complianceStatus: ComplianceStatus = ComplianceStatus.COMPLIANT
  if (hasExpiredMandatory) {
    complianceStatus = ComplianceStatus.EXPIRED_DOCUMENTS
  } else if (hasRejectedMandatory || rejectedCount > 0 || expiredCount > 0) {
    complianceStatus = ComplianceStatus.NON_COMPLIANT
  } else if (docs.length === 0 || hasUnverifiedMandatory || pendingCount > 0) {
    complianceStatus = ComplianceStatus.PENDING
  }

  return {
    complianceStatus,
    hasExpiredMandatory,
    expiredCount,
    rejectedCount,
    pendingCount,
  }
}

export class SupplierDocumentService {
  private auditService: SupplierAuditService

  constructor() {
    this.auditService = new SupplierAuditService()
  }

  /**
   * Record uploaded statutory document metadata
   */
  async recordDocumentUpload(
    input: CreateSupplierDocumentInput,
    context: { companyId: bigint; employeeId: bigint },
  ): Promise<SupplierDocumentDTO> {
    const validated = CreateSupplierDocumentSchema.parse(input)
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId')
    const safeFileKey = assertCompanyScopedFilePath(context.companyId, validated.fileKey)

    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    })

    const doc = await prisma.supplierDocument.create({
      data: {
        supplierId,
        documentType: validated.documentType,
        documentNumber: validated.documentNumber || null,
        fileKey: safeFileKey,
        fileName: validated.fileName,
        mimeType: validated.mimeType,
        fileSizeBytes: validated.fileSizeBytes,
        issueDate: validated.issueDate ? new Date(validated.issueDate) : null,
        expirationDate: validated.expirationDate ? new Date(validated.expirationDate) : null,
        isMandatory: validated.isMandatory,
        verificationStatus: 'PENDING',
        notes: validated.notes || null,
      },
      include: {
        verifiedByEmployee: true,
      },
    })

    await this.evaluateSupplierCompliance(supplierId, context.companyId)

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'DOCUMENT_UPLOADED',
      actorEmployeeId: context.employeeId,
      details: `Uploaded ${validated.documentType} (${validated.fileName}) for supplier ${supplier.code}`,
    })

    return this.mapToDTO(doc)
  }

  /**
   * Upload file bytes to Supabase Storage and persist compliance document metadata
   */
  async uploadAndRecordDocument(
    input: UploadSupplierDocumentFileInput,
    context: { companyId: bigint; employeeId: bigint },
  ): Promise<SupplierDocumentDTO> {
    const validated = UploadSupplierDocumentFileSchema.parse(input)
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId')

    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    })

    const sanitizedName = validated.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    const fileKey = `${context.companyId.toString()}/${supplierId.toString()}/${Date.now()}-${sanitizedName}`
    const base64Body = validated.fileBase64.includes(',')
      ? (validated.fileBase64.split(',').pop() ?? '')
      : validated.fileBase64
    const buffer = Buffer.from(base64Body, 'base64')

    const admin = getSupabaseAdmin()
    const { error: uploadError } = await admin.storage
      .from(SUPPLIER_DOCUMENTS_BUCKET)
      .upload(fileKey, buffer, {
        contentType: validated.mimeType,
        upsert: false,
      })

    if (uploadError) {
      throw new Error(uploadError.message || 'Failed to upload compliance document to storage')
    }

    try {
      const doc = await prisma.supplierDocument.create({
        data: {
          supplierId,
          documentType: validated.documentType,
          documentNumber: validated.documentNumber || null,
          fileKey,
          fileName: validated.fileName,
          mimeType: validated.mimeType,
          fileSizeBytes: validated.fileSizeBytes,
          issueDate: validated.issueDate ? new Date(validated.issueDate) : null,
          expirationDate: validated.expirationDate ? new Date(validated.expirationDate) : null,
          isMandatory: validated.isMandatory,
          verificationStatus: 'PENDING',
          notes: validated.notes || null,
        },
        include: {
          verifiedByEmployee: true,
        },
      })

      await this.evaluateSupplierCompliance(supplierId, context.companyId)

      await this.auditService.logSecurityEvent({
        supplierId,
        action: 'DOCUMENT_UPLOADED',
        actorEmployeeId: context.employeeId,
        details: `Uploaded ${validated.documentType} (${validated.fileName}) for supplier ${supplier.code}`,
      })

      return this.mapToDTO(doc)
    } catch (err) {
      try {
        await admin.storage.from(SUPPLIER_DOCUMENTS_BUCKET).remove([fileKey])
      } catch {
        // Best-effort cleanup
      }
      throw err
    }
  }

  /**
   * Generate a short-lived signed download URL for an authorized supplier document
   */
  async generateDocumentDownloadUrl(
    documentId: bigint,
    companyId: bigint,
    expiresInSeconds = 300,
  ): Promise<{ downloadUrl: string; fileName: string }> {
    const doc = await prisma.supplierDocument.findFirst({
      where: {
        id: documentId,
        supplier: { companyId },
      },
    })
    if (!doc) {
      throw new Error('Compliance document not found in your company')
    }

    const safeFilePath = assertCompanyScopedFilePath(companyId, doc.fileKey)
    const safeTtlSeconds = Math.min(Math.max(Math.trunc(expiresInSeconds ?? 300), 10), 900)

    const admin = getSupabaseAdmin()
    const { data, error } = await admin.storage
      .from(SUPPLIER_DOCUMENTS_BUCKET)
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

  /**
   * Verify or reject a compliance document
   */
  async verifyDocument(
    input: VerifySupplierDocumentInput,
    context: { companyId: bigint; employeeId: bigint },
  ): Promise<SupplierDocumentDTO> {
    const validated = VerifySupplierDocumentSchema.parse(input)
    const documentId = parseBigIntId(validated.documentId, 'documentId')

    const existing = await prisma.supplierDocument.findFirstOrThrow({
      where: {
        id: documentId,
        supplier: { companyId: context.companyId },
      },
      include: { supplier: true },
    })

    const updated = await prisma.supplierDocument.update({
      where: { id: documentId },
      data: {
        verificationStatus: validated.decision,
        verifiedByEmployeeId: context.employeeId,
        verifiedAt: new Date(),
        rejectionReason: validated.rejectionReason || null,
      },
      include: {
        verifiedByEmployee: true,
      },
    })

    await this.evaluateSupplierCompliance(existing.supplierId, context.companyId)

    await this.auditService.logSecurityEvent({
      supplierId: existing.supplierId,
      action: `DOCUMENT_${validated.decision}`,
      actorEmployeeId: context.employeeId,
      details: `${validated.decision} decision on ${existing.documentType} (${existing.fileName})${
        validated.rejectionReason ? `. Reason: ${validated.rejectionReason}` : ''
      }`,
    })

    return this.mapToDTO(updated)
  }

  /**
   * List all compliance documents for a supplier
   */
  async listSupplierDocuments(
    supplierId: bigint,
    companyId: bigint,
  ): Promise<SupplierDocumentDTO[]> {
    const docs = await prisma.supplierDocument.findMany({
      where: {
        supplierId,
        supplier: { companyId },
      },
      include: {
        verifiedByEmployee: true,
      },
      orderBy: [{ isMandatory: 'desc' }, { expirationDate: 'asc' }],
    })

    return docs.map((d) => this.mapToDTO(d))
  }

  /**
   * Delete a compliance document and remove its storage object best-effort
   */
  async deleteDocument(
    documentId: bigint,
    supplierId: bigint,
    context: { companyId: bigint; employeeId: bigint },
  ): Promise<void> {
    const doc = await prisma.supplierDocument.findFirstOrThrow({
      where: {
        id: documentId,
        supplierId,
        supplier: { companyId: context.companyId },
      },
    })

    try {
      const safeFilePath = assertCompanyScopedFilePath(context.companyId, doc.fileKey)
      const admin = getSupabaseAdmin()
      await admin.storage.from(SUPPLIER_DOCUMENTS_BUCKET).remove([safeFilePath])
    } catch {
      // Non-fatal if storage object already deleted or offline
    }

    await prisma.supplierDocument.delete({
      where: { id: documentId },
    })

    await this.evaluateSupplierCompliance(supplierId, context.companyId)

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'DOCUMENT_DELETED',
      actorEmployeeId: context.employeeId,
      details: `Deleted compliance document ${doc.documentType} (${doc.fileName})`,
    })
  }

  /**
   * Evaluates overall statutory compliance and updates supplier complianceStatus
   */
  async evaluateSupplierCompliance(
    supplierId: bigint,
    companyId: bigint,
  ): Promise<{
    complianceStatus: ComplianceStatus
    hasExpiredMandatory: boolean
    expiredCount: number
    rejectedCount: number
    pendingCount: number
  }> {
    const docs = await prisma.supplierDocument.findMany({
      where: {
        supplierId,
        supplier: { companyId },
      },
    })

    const summary = computeSupplierComplianceSummary(docs)

    await prisma.supplier.update({
      where: { id: supplierId },
      data: { complianceStatus: summary.complianceStatus },
    })

    return summary
  }

  private mapToDTO(doc: any): SupplierDocumentDTO {
    const now = new Date()
    let isExpired = doc.verificationStatus === 'EXPIRED'
    let daysUntilExpiration: number | null = null

    if (doc.expirationDate) {
      const exp = new Date(doc.expirationDate)
      if (exp < now) isExpired = true
      const diffMs = exp.getTime() - now.getTime()
      daysUntilExpiration = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
    }

    return {
      id: doc.id.toString(),
      supplierId: doc.supplierId.toString(),
      documentType: doc.documentType as DocumentType,
      documentNumber: doc.documentNumber,
      fileName: doc.fileName,
      fileKey: doc.fileKey,
      downloadUrl: undefined,
      mimeType: doc.mimeType,
      fileSizeBytes: doc.fileSizeBytes,
      issueDate: doc.issueDate ? doc.issueDate.toISOString().split('T')[0] : null,
      expirationDate: doc.expirationDate ? doc.expirationDate.toISOString().split('T')[0] : null,
      isMandatory: doc.isMandatory,
      isExpired,
      daysUntilExpiration,
      verificationStatus: doc.verificationStatus as DocumentVerificationStatus,
      verifiedByEmployeeName: doc.verifiedByEmployee
        ? `${doc.verifiedByEmployee.firstName} ${doc.verifiedByEmployee.lastName}`
        : null,
      verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
      rejectionReason: doc.rejectionReason,
      notes: doc.notes,
      createdAt: doc.createdAt.toISOString(),
    }
  }
}

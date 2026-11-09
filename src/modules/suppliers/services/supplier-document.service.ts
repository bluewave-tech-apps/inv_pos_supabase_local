/**
 * Supplier Compliance Document Service
 * Feature: 009-supplier-management (US6: T063)
 * @module modules/suppliers/services/supplier-document.service
 */

import { prisma } from '@/lib/db/prisma';
import {
  CreateSupplierDocumentSchema,
  VerifySupplierDocumentSchema,
  type CreateSupplierDocumentInput,
  type VerifySupplierDocumentInput,
} from '../schemas/supplier-document.schema';
import { SupplierAuditService } from './supplier-audit.service';
import {
  ComplianceStatus,
  type SupplierDocumentDTO,
  type DocumentVerificationStatus,
  type DocumentType,
} from '../types/supplier.types';

export class SupplierDocumentService {
  private auditService: SupplierAuditService;

  constructor() {
    this.auditService = new SupplierAuditService();
  }

  /**
   * Record uploaded statutory document metadata
   */
  async recordDocumentUpload(
    input: CreateSupplierDocumentInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierDocumentDTO> {
    const validated = CreateSupplierDocumentSchema.parse(input);
    const supplierId = BigInt(validated.supplierId);

    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    });

    const doc = await prisma.supplierDocument.create({
      data: {
        supplierId,
        documentType: validated.documentType,
        documentNumber: validated.documentNumber || null,
        fileKey: validated.fileKey,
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
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'DOCUMENT_UPLOADED',
      actorEmployeeId: context.employeeId,
      details: `Uploaded ${validated.documentType} (${validated.fileName}) for supplier ${supplier.code}`,
    });

    return this.mapToDTO(doc);
  }

  /**
   * Verify or reject a compliance document
   */
  async verifyDocument(
    input: VerifySupplierDocumentInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierDocumentDTO> {
    const validated = VerifySupplierDocumentSchema.parse(input);
    const documentId = BigInt(validated.documentId);

    const existing = await prisma.supplierDocument.findFirstOrThrow({
      where: {
        id: documentId,
        supplier: { companyId: context.companyId },
      },
      include: { supplier: true },
    });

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
    });

    // Evaluate overall supplier compliance
    await this.evaluateSupplierCompliance(existing.supplierId, context.companyId);

    await this.auditService.logSecurityEvent({
      supplierId: existing.supplierId,
      action: `DOCUMENT_${validated.decision}`,
      actorEmployeeId: context.employeeId,
      details: `${validated.decision} decision on ${existing.documentType} (${existing.fileName})${
        validated.rejectionReason ? `. Reason: ${validated.rejectionReason}` : ''
      }`,
    });

    return this.mapToDTO(updated);
  }

  /**
   * List all compliance documents for a supplier
   */
  async listSupplierDocuments(
    supplierId: bigint,
    companyId: bigint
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
    });

    return docs.map((d) => this.mapToDTO(d));
  }

  /**
   * Delete a compliance document
   */
  async deleteDocument(
    documentId: bigint,
    supplierId: bigint,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<void> {
    const doc = await prisma.supplierDocument.findFirstOrThrow({
      where: {
        id: documentId,
        supplierId,
        supplier: { companyId: context.companyId },
      },
    });

    await prisma.supplierDocument.delete({
      where: { id: documentId },
    });

    await this.evaluateSupplierCompliance(supplierId, context.companyId);

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'DOCUMENT_DELETED',
      actorEmployeeId: context.employeeId,
      details: `Deleted compliance document ${doc.documentType} (${doc.fileName})`,
    });
  }

  /**
   * Evaluates overall statutory compliance and updates supplier complianceStatus
   */
  async evaluateSupplierCompliance(
    supplierId: bigint,
    companyId: bigint
  ): Promise<{
    complianceStatus: ComplianceStatus;
    hasExpiredMandatory: boolean;
    expiredCount: number;
    pendingCount: number;
  }> {
    const docs = await prisma.supplierDocument.findMany({
      where: {
        supplierId,
        supplier: { companyId },
      },
    });

    const now = new Date();
    let hasExpiredMandatory = false;
    let expiredCount = 0;
    let pendingCount = 0;

    for (const doc of docs) {
      const isExpired = doc.expirationDate ? doc.expirationDate < now : false;
      if (isExpired) {
        expiredCount++;
        if (doc.isMandatory) {
          hasExpiredMandatory = true;
        }
      }
      if (doc.verificationStatus === 'PENDING') {
        pendingCount++;
      }
    }

    let status: ComplianceStatus = ComplianceStatus.COMPLIANT;
    if (hasExpiredMandatory) {
      status = ComplianceStatus.EXPIRED_DOCUMENTS;
    } else if (expiredCount > 0) {
      status = ComplianceStatus.NON_COMPLIANT;
    } else if (pendingCount > 0 || docs.length === 0) {
      status = ComplianceStatus.PENDING;
    }

    await prisma.supplier.update({
      where: { id: supplierId },
      data: { complianceStatus: status },
    });

    return {
      complianceStatus: status,
      hasExpiredMandatory,
      expiredCount,
      pendingCount,
    };
  }

  private mapToDTO(doc: any): SupplierDocumentDTO {
    const now = new Date();
    let isExpired = false;
    let daysUntilExpiration: number | null = null;

    if (doc.expirationDate) {
      const exp = new Date(doc.expirationDate);
      isExpired = exp < now;
      const diffMs = exp.getTime() - now.getTime();
      daysUntilExpiration = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    }

    return {
      id: doc.id.toString(),
      supplierId: doc.supplierId.toString(),
      documentType: doc.documentType as DocumentType,
      documentNumber: doc.documentNumber,
      fileName: doc.fileName,
      fileKey: doc.fileKey,
      downloadUrl: `/api/storage/suppliers/${doc.fileKey}`,
      mimeType: doc.mimeType,
      fileSizeBytes: doc.fileSizeBytes,
      issueDate: doc.issueDate ? doc.issueDate.toISOString().split('T')[0] : null,
      expirationDate: doc.expirationDate
        ? doc.expirationDate.toISOString().split('T')[0]
        : null,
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
    };
  }
}

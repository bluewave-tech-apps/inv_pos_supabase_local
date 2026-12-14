/**
 * Customer Notes & Private Documents (Supabase Storage Signed URLs) Service
 * Feature: 018-customer-management (T056)
 */

import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/db/prisma';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  AttachCustomerDocumentInputSchema,
  CustomerNoteInputSchema,
  type AttachCustomerDocumentInput,
  type CustomerNoteInput,
} from '../schemas/customer.schema';
import type { CustomerDocumentDto, CustomerNoteDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { CustomerDomainError } from './customer.service';

export const CUSTOMER_DOCUMENTS_BUCKET = 'customer-documents';

export function verifyCustomerDocumentMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.byteLength === 0) return false;
  switch (mimeType.trim().toLowerCase()) {
    case 'application/pdf':
      return buffer.byteLength >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'image/jpeg':
      return (
        buffer.byteLength >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    case 'image/png':
      return (
        buffer.byteLength >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      return (
        buffer.byteLength >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

export class CustomerNotesDocsService {
  private mapNoteDto(row: any): CustomerNoteDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      customerId: row.customerId.toString(),
      title: row.title ?? null,
      content: row.content,
      isPinned: row.isPinned,
      createdByEmployeeId: row.createdByEmployeeId.toString(),
      createdByEmployeeName: row.createdByEmployee
        ? `${row.createdByEmployee.firstName} ${row.createdByEmployee.lastName}`.trim()
        : null,
      updatedByEmployeeId: row.updatedByEmployeeId
        ? row.updatedByEmployeeId.toString()
        : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapDocumentDto(row: any): CustomerDocumentDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      customerId: row.customerId.toString(),
      documentType: row.documentType,
      documentNumber: row.documentNumber ?? null,
      storageBucket: row.storageBucket,
      fileKey: row.fileKey,
      fileName: row.fileName,
      mimeType: row.mimeType,
      fileSizeBytes: row.fileSizeBytes,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString().split('T')[0] : null,
      notes: row.notes ?? null,
      uploadedByEmployeeId: row.uploadedByEmployeeId.toString(),
      uploadedByEmployeeName: row.uploadedByEmployee
        ? `${row.uploadedByEmployee.firstName} ${row.uploadedByEmployee.lastName}`.trim()
        : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listNotes(
    companyId: string | bigint,
    customerId: string | bigint
  ): Promise<CustomerNoteDto[]> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const rows = await prisma.customerNote.findMany({
      where: { companyId: cid, customerId: custId, deletedAt: null },
      include: {
        createdByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((r) => this.mapNoteDto(r));
  }

  async addNote(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: CustomerNoteInput,
    actorEmployeeId: string | bigint
  ): Promise<CustomerNoteDto> {
    const input = CustomerNoteInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    return prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
        select: { id: true },
      });
      if (!cust) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }

      const created = await tx.customerNote.create({
        data: {
          companyId: cid,
          customerId: custId,
          title: input.title?.trim() || null,
          content: input.content.trim(),
          isPinned: input.isPinned,
          createdByEmployeeId: empId,
          updatedByEmployeeId: empId,
        },
        include: {
          createdByEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerNote',
        entityId: created.id,
        action: 'NOTE_ADDED',
        actorEmployeeId: empId,
      });

      return this.mapNoteDto(created);
    });
  }

  async deleteNote(
    companyId: string | bigint,
    customerId: string | bigint,
    noteId: string | bigint,
    actorEmployeeId: string | bigint
  ): Promise<void> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const nid = BigInt(String(noteId));
    const empId = BigInt(String(actorEmployeeId));

    await prisma.$transaction(async (tx) => {
      const existing = await tx.customerNote.findFirst({
        where: { id: nid, companyId: cid, customerId: custId, deletedAt: null },
      });
      if (!existing) {
        throw new CustomerDomainError(`Note #${noteId} not found.`, 'NOT_FOUND', 404);
      }

      await tx.customerNote.update({
        where: { id: nid },
        data: { deletedAt: new Date(), updatedByEmployeeId: empId },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerNote',
        entityId: nid,
        action: 'NOTE_DELETED',
        actorEmployeeId: empId,
      });
    });
  }

  async listDocuments(
    companyId: string | bigint,
    customerId: string | bigint
  ): Promise<CustomerDocumentDto[]> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const rows = await prisma.customerDocument.findMany({
      where: { companyId: cid, customerId: custId, deletedAt: null },
      include: {
        uploadedByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return rows.map((r) => this.mapDocumentDto(r));
  }

  /**
   * Generates a deterministic private bucket key and uploads binary content
   * when provided, or attaches metadata for a pre-uploaded private object.
   */
  async attachDocument(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: AttachCustomerDocumentInput & { base64Content?: string },
    actorEmployeeId: string | bigint
  ): Promise<CustomerDocumentDto> {
    const ALLOWED_DOCUMENT_MIMES = new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
    ]);
    const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    const expectedPrefix = `${cid.toString()}/${custId.toString()}/`;
    let fileKey = rawInput.fileKey?.trim();
    if (fileKey) {
      if (
        fileKey.includes('..') ||
        fileKey.includes('\\') ||
        !fileKey.startsWith(expectedPrefix)
      ) {
        throw new CustomerDomainError(
          'Invalid document storage key for customer scope.',
          'VALIDATION_ERROR',
          400
        );
      }
    } else {
      const safeName = (rawInput.fileName || 'document')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 100);
      fileKey = `${expectedPrefix}${randomUUID()}-${safeName}`;
    }

    const input = AttachCustomerDocumentInputSchema.parse({
      ...rawInput,
      fileKey,
    });

    const normalizedMime = input.mimeType.trim().toLowerCase();
    if (!ALLOWED_DOCUMENT_MIMES.has(normalizedMime)) {
      throw new CustomerDomainError(
        `Unsupported document MIME type '${input.mimeType}'. Allowed: PDF, PNG, JPEG, WEBP.`,
        'VALIDATION_ERROR',
        400
      );
    }
    if (input.fileSizeBytes > MAX_DOCUMENT_BYTES) {
      throw new CustomerDomainError(
        'Document exceeds maximum allowed upload size of 15 MB.',
        'VALIDATION_ERROR',
        400
      );
    }

    if (rawInput.base64Content) {
      const admin = getSupabaseAdmin();
      const buffer = Buffer.from(rawInput.base64Content, 'base64');
      if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
        throw new CustomerDomainError(
          'Decoded document payload exceeds maximum allowed upload size of 15 MB.',
          'VALIDATION_ERROR',
          400
        );
      }
      if (!verifyCustomerDocumentMagicBytes(buffer, normalizedMime)) {
        throw new CustomerDomainError(
          'Uploaded file content does not match declared MIME type.',
          'VALIDATION_ERROR',
          400
        );
      }
      const { error } = await admin.storage
        .from(CUSTOMER_DOCUMENTS_BUCKET)
        .upload(input.fileKey, buffer, {
          contentType: normalizedMime,
          upsert: false,
        });
      if (error) {
        throw new CustomerDomainError(`Failed to upload document binary: ${error.message}`);
      }
    }

    return prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
        select: { id: true },
      });
      if (!cust) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }

      const created = await tx.customerDocument.create({
        data: {
          companyId: cid,
          customerId: custId,
          documentType: input.documentType.trim(),
          documentNumber: input.documentNumber?.trim() || null,
          storageBucket: CUSTOMER_DOCUMENTS_BUCKET,
          fileKey: input.fileKey,
          fileName: input.fileName.trim(),
          mimeType: input.mimeType.trim(),
          fileSizeBytes: input.fileSizeBytes,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          notes: input.notes?.trim() || null,
          uploadedByEmployeeId: empId,
        },
        include: {
          uploadedByEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerDocument',
        entityId: created.id,
        action: 'DOCUMENT_ATTACHED',
        actorEmployeeId: empId,
        newValues: {
          documentType: created.documentType,
          fileName: created.fileName,
        },
        recordSecurityAudit: true,
      });

      return this.mapDocumentDto(created);
    });
  }

  async getDocumentSignedUrl(
    companyId: string | bigint,
    customerId: string | bigint,
    documentId: string | bigint,
    expiresInSeconds = 300
  ): Promise<{ signedUrl: string; expiresInSeconds: number; fileName: string }> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const docId = BigInt(String(documentId));

    const doc = await prisma.customerDocument.findFirst({
      where: {
        id: docId,
        companyId: cid,
        customerId: custId,
        deletedAt: null,
      },
    });
    if (!doc) {
      throw new CustomerDomainError(`Document #${documentId} not found.`, 'NOT_FOUND', 404);
    }

    const safeExpiresIn = Math.min(Math.max(Math.trunc(expiresInSeconds || 300), 10), 900);
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.storage
      .from(doc.storageBucket || CUSTOMER_DOCUMENTS_BUCKET)
      .createSignedUrl(doc.fileKey, safeExpiresIn, {
        download: doc.fileName,
      });

    if (error || !data?.signedUrl) {
      throw new CustomerDomainError(
        `Unable to generate signed download URL: ${error?.message ?? 'Unknown storage error'}`
      );
    }

    return {
      signedUrl: data.signedUrl,
      expiresInSeconds: safeExpiresIn,
      fileName: doc.fileName,
    };
  }

  async deleteDocument(
    companyId: string | bigint,
    customerId: string | bigint,
    documentId: string | bigint,
    actorEmployeeId: string | bigint
  ): Promise<void> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const docId = BigInt(String(documentId));
    const empId = BigInt(String(actorEmployeeId));

    await prisma.$transaction(async (tx) => {
      const existing = await tx.customerDocument.findFirst({
        where: { id: docId, companyId: cid, customerId: custId, deletedAt: null },
      });
      if (!existing) {
        throw new CustomerDomainError(`Document #${documentId} not found.`, 'NOT_FOUND', 404);
      }

      await tx.customerDocument.update({
        where: { id: docId },
        data: { deletedAt: new Date() },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerDocument',
        entityId: docId,
        action: 'DOCUMENT_DELETED',
        actorEmployeeId: empId,
        oldValues: { fileName: existing.fileName },
        recordSecurityAudit: true,
      });
    });
  }
}

export const customerNotesDocsService = new CustomerNotesDocsService();

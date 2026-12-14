/**
 * Supplier Compliance Document Server Functions & API
 * Feature: 009-supplier-management (US6: T065)
 * @module modules/suppliers/api/supplier-documents.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierDocumentService } from '../services/supplier-document.service';
import { SupplierDocumentMonitorService } from '../services/supplier-document-monitor.service';
import {
  CreateSupplierDocumentSchema,
  GetSupplierDocumentDownloadUrlSchema,
  UploadSupplierDocumentFileSchema,
  VerifySupplierDocumentSchema,
} from '../schemas/supplier-document.schema';

const getDocumentService = () => new SupplierDocumentService();
const getMonitorService = () => new SupplierDocumentMonitorService();

/**
 * Record a statutory document upload (legacy metadata endpoint)
 */
export const recordSupplierDocumentUploadServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateSupplierDocumentSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.document.manage', {
      isMutation: true,
    });
    return await getDocumentService().recordDocumentUpload(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * Upload a compliance document to Supabase Storage and record its metadata
 */
export const uploadSupplierDocumentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UploadSupplierDocumentFileSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.document.manage', {
      isMutation: true,
    });
    return await getDocumentService().uploadAndRecordDocument(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * Generate a short-lived signed download URL for a supplier document
 */
export const getSupplierDocumentDownloadUrlServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => GetSupplierDocumentDownloadUrlSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.document.view',
      'suppliers.document.manage',
      'suppliers.document.verify',
      'suppliers.supplier.view',
    ]);
    return await getDocumentService().generateDocumentDownloadUrl(
      parseBigIntId(data.documentId, 'documentId'),
      ctx.companyId,
      data.expiresInSeconds
    );
  });

/**
 * Verify or reject a compliance document
 */
export const verifySupplierDocumentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => VerifySupplierDocumentSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.document.verify', {
      isMutation: true,
    });
    return await getDocumentService().verifyDocument(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * List all compliance documents for a supplier
 */
export const listSupplierDocumentsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.document.view',
      'suppliers.document.manage',
      'suppliers.document.verify',
      'suppliers.supplier.view',
    ]);
    return await getDocumentService().listSupplierDocuments(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * Delete a compliance document
 */
export const deleteSupplierDocumentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z.object({ id: z.string().min(1), supplierId: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.document.manage', {
      isMutation: true,
    });
    await getDocumentService().deleteDocument(
      parseBigIntId(data.id, 'documentId'),
      parseBigIntId(data.supplierId, 'supplierId'),
      {
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
      }
    );
    return { success: true };
  });

/**
 * Trigger manual expiration sweep (for compliance officers)
 */
export const runDocumentExpirationSweepServerFn = createServerFn({ method: 'POST' })
  .handler(async () => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.document.manage', {
      isMutation: true,
    });
    return await getMonitorService().runExpirationSweep(ctx.companyId);
  });


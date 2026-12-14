/**
 * Supplier Compliance Document Server Functions & API
 * Feature: 009-supplier-management (US6: T065)
 * @module modules/suppliers/api/supplier-documents.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthorizedSupplierContext } from '../utils/supplier-auth.server';
import { SupplierDocumentService } from '../services/supplier-document.service';
import { SupplierDocumentMonitorService } from '../services/supplier-document-monitor.service';
import {
  CreateSupplierDocumentSchema,
  VerifySupplierDocumentSchema,
} from '../schemas/supplier-document.schema';

const getDocumentService = () => new SupplierDocumentService();
const getMonitorService = () => new SupplierDocumentMonitorService();

/**
 * Record a statutory document upload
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
    const ctx = await requireAuthorizedSupplierContext('suppliers.document.view');
    return await getDocumentService().listSupplierDocuments(
      BigInt(supplierId),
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
    await getDocumentService().deleteDocument(BigInt(data.id), BigInt(data.supplierId), {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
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


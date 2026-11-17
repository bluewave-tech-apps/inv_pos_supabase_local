/**
 * TanStack Start Server Functions for Notes, Private Documents, Timeline,
 * Customer Merge, Bulk CSV Import/Export, and Customer Reports.
 * Feature: 018-customer-management (T061)
 */

import { createServerFn } from '@tanstack/react-start';
import {
  AttachCustomerDocumentInputSchema,
  CustomerListQuerySchema,
  CustomerNoteInputSchema,
  ImportCustomersInputSchema,
  MergeCustomersInputSchema,
} from '../schemas/customer.schema';
import { serializeJsonSafe } from '../utils/customer-api-response';

export const getCustomerHistoryFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string; limit?: number; category?: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerHistoryService } = await import('../services/customer-history.service');
    const ctx = await requireAuthorizedCustomerContext('customers.history.view');
    const items = await customerHistoryService.getCustomerTimeline(
      ctx.companyId,
      data.customerId,
      { limit: data.limit, category: data.category as any }
    );
    return serializeJsonSafe(items);
  });

export const listCustomerNotesFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.notes.view');
    const items = await customerNotesDocsService.listNotes(ctx.companyId, data.customerId);
    return serializeJsonSafe(items);
  });

export const addCustomerNoteFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: CustomerNoteInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.notes.manage');
    const note = await customerNotesDocsService.addNote(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(note);
  });

export const deleteCustomerNoteFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; noteId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.notes.manage');
    await customerNotesDocsService.deleteNote(
      ctx.companyId,
      data.customerId,
      data.noteId,
      ctx.employeeId
    );
    return { ok: true };
  });

export const listCustomerDocumentsFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.documents.view');
    const items = await customerNotesDocsService.listDocuments(ctx.companyId, data.customerId);
    return serializeJsonSafe(items);
  });

export const attachCustomerDocumentFn = createServerFn({ method: 'POST' })
  .validator(
    (data: { customerId: string; payload: Record<string, unknown> & { base64Content?: string } }) =>
      data
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.documents.manage');
    const doc = await customerNotesDocsService.attachDocument(
      ctx.companyId,
      data.customerId,
      data.payload as any,
      ctx.employeeId
    );
    return serializeJsonSafe(doc);
  });

export const getCustomerDocumentSignedUrlFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string; documentId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.documents.view');
    return await customerNotesDocsService.getDocumentSignedUrl(
      ctx.companyId,
      data.customerId,
      data.documentId
    );
  });

export const deleteCustomerDocumentFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; documentId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerNotesDocsService } = await import('../services/customer-notes-docs.service');
    const ctx = await requireAuthorizedCustomerContext('customers.documents.manage');
    await customerNotesDocsService.deleteDocument(
      ctx.companyId,
      data.customerId,
      data.documentId,
      ctx.employeeId
    );
    return { ok: true };
  });

export const mergeCustomersFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => MergeCustomersInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerMergeService } = await import('../services/customer-merge.service');
    const ctx = await requireAuthorizedCustomerContext('customers.merge');
    const result = await customerMergeService.mergeCustomers(
      ctx.companyId,
      data,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const listCustomerMergeHistoryFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthorizedCustomerContext } = await import(
    '../utils/customer-request-guard.server'
  );
  const { customerMergeService } = await import('../services/customer-merge.service');
  const ctx = await requireAuthorizedCustomerContext('customers.merge');
  const items = await customerMergeService.listMergeHistory(ctx.companyId);
  return serializeJsonSafe(items);
});

export const importCustomersCsvFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ImportCustomersInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerImportExportService } = await import(
      '../services/customer-import-export.service'
    );
    const ctx = await requireAuthorizedCustomerContext('customers.import');
    const result = await customerImportExportService.importCustomersCsv(
      ctx.companyId,
      data,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const exportCustomersCsvFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => CustomerListQuerySchema.partial().parse(data ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerImportExportService } = await import(
      '../services/customer-import-export.service'
    );
    const ctx = await requireAuthorizedCustomerContext('customers.export');
    return await customerImportExportService.exportCustomersCsv(ctx.companyId, data);
  });

export const getCustomerReportsSummaryFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthorizedCustomerContext } = await import(
    '../utils/customer-request-guard.server'
  );
  const { customerReportsService } = await import('../services/customer-reports.service');
  const ctx = await requireAuthorizedCustomerContext('customers.reports.view');
  const report = await customerReportsService.getSummaryReport(ctx.companyId);
  return serializeJsonSafe(report);
});

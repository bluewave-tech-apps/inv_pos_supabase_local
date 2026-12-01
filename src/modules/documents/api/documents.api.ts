/**
 * Server Functions for Document Sequences, Templates, Rendering & Print Logging
 * Feature: 010-transactions-management (US9: T065)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  UpsertDocumentSequenceSchema,
  UpsertInvoiceTemplateSchema,
  DocumentLayoutFormatSchema,
} from '../schemas/document.schema';
import { documentSequenceService } from '../services/document-sequence.service';
import { documentRenderingService } from '../services/document-rendering.service';
import { documentPrintLogService } from '../services/document-print-log.service';

export const listDocumentSequencesServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().min(1).optional() }))
  .handler(async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['document.sequence.manage', 'document.print.execute'],
    });
    return await documentSequenceService.listSequences(ctx.companyId.toString());
  });

export const upsertDocumentSequenceServerFn = createServerFn({ method: 'POST' })
  .validator(
    UpsertDocumentSequenceSchema.extend({
      companyId: z.string().min(1).optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'document.sequence.manage',
    });
    return await documentSequenceService.upsertSequence({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

export const listInvoiceTemplatesServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      documentType: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['document.template.manage', 'document.print.execute'],
    });
    return await documentRenderingService.listTemplates(
      ctx.companyId.toString(),
      data.documentType
    );
  });

export const upsertInvoiceTemplateServerFn = createServerFn({ method: 'POST' })
  .validator(
    UpsertInvoiceTemplateSchema.extend({
      companyId: z.string().min(1).optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'document.template.manage',
    });
    return await documentRenderingService.upsertTemplate({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });

export const renderAndPrintDocumentServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      documentType: z.string().min(1),
      documentId: z.string().min(1),
      templateId: z.string().optional(),
      format: DocumentLayoutFormatSchema.optional(),
      printerName: z.string().optional(),
      printedByEmployeeId: z.string().optional(),
      recordPrintLog: z.boolean().optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['document.print.execute', 'pos.receipt.print'],
    });
    return await documentRenderingService.renderAndPrintDocument({
      ...data,
      companyId: ctx.companyId.toString(),
      printedByEmployeeId: ctx.employeeId.toString(),
    });
  });

export const listDocumentPrintLogsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      documentType: z.string().optional(),
      documentId: z.string().optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['document.print.execute', 'document.template.manage'],
    });
    return await documentPrintLogService.listPrintLogs({
      ...data,
      companyId: ctx.companyId.toString(),
    });
  });


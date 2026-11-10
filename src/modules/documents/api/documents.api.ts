/**
 * Server Functions for Document Sequences, Templates, Rendering & Print Logging
 * Feature: 010-transactions-management (US9: T065)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  UpsertDocumentSequenceSchema,
  UpsertInvoiceTemplateSchema,
  DocumentLayoutFormatSchema,
} from '../schemas/document.schema';
import { documentSequenceService } from '../services/document-sequence.service';
import { documentRenderingService } from '../services/document-rendering.service';
import { documentPrintLogService } from '../services/document-print-log.service';

export const listDocumentSequencesServerFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ companyId: z.string().min(1) }))
  .handler(async ({ data }) => {
    return await documentSequenceService.listSequences(data.companyId);
  });

export const upsertDocumentSequenceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    UpsertDocumentSequenceSchema.extend({
      companyId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    return await documentSequenceService.upsertSequence(data);
  });

export const listInvoiceTemplatesServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      documentType: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    return await documentRenderingService.listTemplates(data.companyId, data.documentType);
  });

export const upsertInvoiceTemplateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    UpsertInvoiceTemplateSchema.extend({
      companyId: z.string().min(1),
    })
  )
  .handler(async ({ data }) => {
    return await documentRenderingService.upsertTemplate(data);
  });

export const renderAndPrintDocumentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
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
    return await documentRenderingService.renderAndPrintDocument(data);
  });

export const listDocumentPrintLogsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    z.object({
      companyId: z.string().min(1),
      documentType: z.string().optional(),
      documentId: z.string().optional(),
      limit: z.number().int().positive().max(200).optional(),
    })
  )
  .handler(async ({ data }) => {
    return await documentPrintLogService.listPrintLogs(data);
  });


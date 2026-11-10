/**
 * Document Sequences & Printing Zod Schemas
 * Feature: 010-transactions-management
 * @module modules/documents/schemas/document.schema
 */

import { z } from 'zod';

export const DocumentLayoutFormatSchema = z.enum([
  'A4',
  'A5',
  'THERMAL_80MM',
  'THERMAL_58MM',
]);

export const PrintTypeSchema = z.enum(['ORIGINAL', 'REPRINT']);

export const GenerateDocumentNumberRequestSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().nullable().optional(),
  terminalId: z.string().nullable().optional(),
  documentType: z.string().min(1),
  prefix: z.string().optional(),
  suffix: z.string().nullable().optional(),
  paddingLength: z.number().int().min(1).max(12).optional(),
  yearlyReset: z.boolean().optional(),
});

export const UpsertDocumentSequenceSchema = z.object({
  id: z.string().optional(),
  companyId: z.string().optional(),
  branchId: z.string().nullable().optional(),
  terminalId: z.string().nullable().optional(),
  documentType: z.string().min(1),
  prefix: z.string().min(1).max(20),
  suffix: z.string().max(20).nullable().optional(),
  paddingLength: z.number().int().min(1).max(12).default(6),
  yearlyReset: z.boolean().default(true),
});

export const DocumentRenderRequestSchema = z.object({
  companyId: z.string().optional(),
  documentType: z.string().min(1),
  documentId: z.string().min(1),
  templateId: z.string().optional(),
  format: DocumentLayoutFormatSchema.optional(),
  isReprint: z.boolean().default(false),
});

export const UpsertInvoiceTemplateSchema = z.object({
  id: z.string().optional(),
  companyId: z.string().optional(),
  templateName: z.string().min(2).max(100),
  documentType: z.string().min(1).max(50),
  layoutFormat: DocumentLayoutFormatSchema,
  logoUrl: z.string().max(255).nullable().optional(),
  headerText: z.string().nullable().optional(),
  footerText: z.string().nullable().optional(),
  returnPolicyText: z.string().nullable().optional(),
  showTaxBreakdown: z.boolean().default(true),
  showQrCode: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export const LogPrintEventRequestSchema = z.object({
  companyId: z.string().optional(),
  documentType: z.string().min(1),
  documentId: z.string().min(1),
  templateId: z.string().optional(),
  printType: PrintTypeSchema,
  printerName: z.string().optional(),
  printStatus: z.enum(['SUCCESS', 'FAILED']).default('SUCCESS'),
});

export type GenerateDocumentNumberRequest = z.infer<typeof GenerateDocumentNumberRequestSchema>;
export type UpsertDocumentSequenceInput = z.infer<typeof UpsertDocumentSequenceSchema>;
export type DocumentRenderRequest = z.infer<typeof DocumentRenderRequestSchema>;
export type UpsertInvoiceTemplateInput = z.infer<typeof UpsertInvoiceTemplateSchema>;
export type LogPrintEventRequest = z.infer<typeof LogPrintEventRequestSchema>;


/**
 * Document Sequences & Printing API Contract
 * Module: Sequences, Templates, & Print Logging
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
  branchId: z.string().optional(),
  terminalId: z.string().optional(),
  documentType: z.string(),
});

export const GenerateDocumentNumberResponseSchema = z.object({
  documentNumber: z.string(),
  sequenceId: z.string(),
  currentVal: z.string(),
});

export const DocumentRenderRequestSchema = z.object({
  documentType: z.string(),
  documentId: z.string(),
  templateId: z.string().optional(),
  format: DocumentLayoutFormatSchema.optional(),
  isReprint: z.boolean().default(false),
});

export const DocumentRenderResponseSchema = z.object({
  documentNumber: z.string(),
  documentType: z.string(),
  format: DocumentLayoutFormatSchema,
  htmlPayload: z.string(),
  printType: PrintTypeSchema,
  copyCount: z.number().int(),
  isWatermarked: z.boolean(),
  watermarkText: z.string().nullable(),
});

export const LogPrintEventRequestSchema = z.object({
  documentType: z.string(),
  documentId: z.string(),
  templateId: z.string().optional(),
  printType: PrintTypeSchema,
  printerName: z.string().optional(),
  printStatus: z.enum(['SUCCESS', 'FAILED']),
});

export type GenerateDocumentNumberRequest = z.infer<typeof GenerateDocumentNumberRequestSchema>;
export type GenerateDocumentNumberResponse = z.infer<typeof GenerateDocumentNumberResponseSchema>;
export type DocumentRenderRequest = z.infer<typeof DocumentRenderRequestSchema>;
export type DocumentRenderResponse = z.infer<typeof DocumentRenderResponseSchema>;
export type LogPrintEventRequest = z.infer<typeof LogPrintEventRequestSchema>;


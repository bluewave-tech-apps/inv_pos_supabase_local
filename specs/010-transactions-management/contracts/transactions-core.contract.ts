/**
 * Core Transactions API Contract
 * Module: Transactions Core & Registry
 */

import { z } from 'zod';

export const TransactionCategorySchema = z.enum([
  'SALES',
  'PURCHASING',
  'INVENTORY',
  'FINANCIAL',
  'RETURN',
  'TRANSFER',
]);

export const TransactionDirectionSchema = z.enum(['IN', 'OUT', 'NONE']);
export const FinancialImpactSchema = z.enum(['DEBIT', 'CREDIT', 'NONE']);

export const TransactionTypeSchema = z.object({
  id: z.number().int(),
  companyId: z.string(),
  code: z.string(),
  name: z.string(),
  category: TransactionCategorySchema,
  sourceModule: z.string(),
  inventoryImpact: TransactionDirectionSchema,
  financialImpact: FinancialImpactSchema,
  requiresApproval: z.boolean(),
  approvalThreshold: z.string().nullable().optional(),
  supportsReversal: z.boolean(),
  isActive: z.boolean(),
});

export const ListTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().default(1),
  limit: z.coerce.number().int().default(20),
  search: z.string().optional(),
  transactionType: z.string().optional(),
  category: TransactionCategorySchema.optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  status: z.string().optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  sortBy: z.string().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const TransactionDetailResponseSchema = z.object({
  id: z.string(),
  transactionNumber: z.string(),
  transactionType: z.string(),
  status: z.string(),
  transactionDate: z.string().datetime(),
  branchId: z.string(),
  warehouseId: z.string(),
  sourceDocumentType: z.string().nullable(),
  sourceDocumentId: z.string().nullable(),
  idempotencyKey: z.string().nullable(),
  inventoryTransactionId: z.string().nullable(),
  createdByEmployee: z.object({
    id: z.string(),
    name: z.string(),
  }),
  approvedByEmployee: z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .nullable(),
  lineage: z.array(
    z.object({
      stage: z.string(),
      documentType: z.string(),
      documentId: z.string(),
      documentNumber: z.string(),
      date: z.string().datetime(),
      amount: z.string().optional(),
      status: z.string(),
    })
  ),
  inventoryMovements: z.array(
    z.object({
      lineId: z.string(),
      inventoryItemId: z.string(),
      itemSku: z.string(),
      itemName: z.string(),
      quantity: z.string(),
      unit: z.string(),
      direction: z.enum(['IN', 'OUT']),
      warehouseName: z.string(),
    })
  ),
  financialMovements: z.array(
    z.object({
      paymentId: z.string(),
      paymentNumber: z.string(),
      method: z.string(),
      amount: z.string(),
      currency: z.string(),
      status: z.string(),
    })
  ),
});

export const ReverseTransactionRequestSchema = z.object({
  transactionId: z.string(),
  reason: z.string().min(5, 'Reversal reason must be at least 5 characters'),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export type TransactionTypeDTO = z.infer<typeof TransactionTypeSchema>;
export type ListTransactionsQuery = z.infer<typeof ListTransactionsQuerySchema>;
export type TransactionDetailResponse = z.infer<typeof TransactionDetailResponseSchema>;
export type ReverseTransactionRequest = z.infer<typeof ReverseTransactionRequestSchema>;


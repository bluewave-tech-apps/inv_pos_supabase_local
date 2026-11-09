/**
 * Purchase Receipt Reversals API Interface & DTO Contracts
 * Controlled receipt reversal, stock availability validation, and ledger compensation.
 * 
 * Branch: 008-purchase-order-receiving
 */

import { z } from 'zod';

export const ReversalLineInputSchema = z.object({
  purchaseReceiptLineId: z.string(),
  reversedBaseQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be positive quantity'),
  locationId: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});
export type ReversalLineInput = z.infer<typeof ReversalLineInputSchema>;

export const CreateReceiptReversalRequestSchema = z.object({
  companyId: z.string(),
  purchaseReceiptId: z.string(),
  reversalReason: z.string().min(5, 'Mandatory reversal reason').max(2000),
  idempotencyKey: z.string().min(10, 'Unique idempotency key required'),
  lines: z.array(ReversalLineInputSchema).min(1, 'At least one line must be reversed'),
});
export type CreateReceiptReversalRequest = z.infer<typeof CreateReceiptReversalRequestSchema>;

export interface PostReceiptReversalResultDTO {
  success: boolean;
  reversalId: string;
  reversalNumber: string;
  inventoryTransactionId: string;
  inventoryTransactionNumber: string;
  status: string;
  postedAt: string;
  parentPurchaseOrderStatus: string;
  affectedBalancesCount: number;
  ledgerEntriesCount: number;
}

export interface PurchaseReceiptReversalLineDTO {
  id: string;
  purchaseReceiptReversalId: string;
  purchaseReceiptLineId: string;
  productId: string;
  productName: string;
  sku: string;
  variantId?: string | null;
  reversedBaseQuantity: string;
  locationId?: string | null;
  locationName?: string | null;
  notes?: string | null;
}

export interface PurchaseReceiptReversalDTO {
  id: string;
  companyId: string;
  purchaseReceiptId: string;
  receiptNumber: string;
  purchaseOrderId: string;
  poNumber: string;
  warehouseId: string;
  warehouseName: string;
  reversalNumber: string;
  reversalDate: string;
  reversalReason: string;
  inventoryTransactionId?: string | null;
  reversedByEmployeeId?: string | null;
  reversedByName?: string | null;
  lines: PurchaseReceiptReversalLineDTO[];
  createdAt: string;
}

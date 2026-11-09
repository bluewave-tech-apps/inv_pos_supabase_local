/**
 * Supplier Financials & Banking API Interface & DTO Contracts
 * Payment modes, credit exposure tracking, encrypted bank accounts, and verification.
 * 
 * Branch: 009-supplier-management
 */

import { z } from 'zod';
import { PaymentModeSchema } from './suppliers-api.contract';

export const BankVerificationStatusSchema = z.enum(['PENDING', 'VERIFIED', 'REJECTED']);
export type BankVerificationStatus = z.infer<typeof BankVerificationStatusSchema>;

export const UpdateSupplierFinancialsRequestSchema = z.object({
  supplierId: z.string(),
  paymentMode: PaymentModeSchema,
  creditLimit: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be non-negative numeric string'),
  creditPeriodDays: z.number().int().min(0),
  creditRating: z.string().max(20).nullable().optional(),
  paymentTerms: z.string().max(100).nullable().optional(),
}).refine(
  (data) => {
    if (data.paymentMode === 'CASH') {
      return Number(data.creditLimit) === 0 && data.creditPeriodDays === 0;
    }
    return true;
  },
  {
    message: 'Suppliers with CASH payment mode cannot have credit limits or payment credit periods',
    path: ['creditLimit'],
  }
);
export type UpdateSupplierFinancialsRequest = z.infer<typeof UpdateSupplierFinancialsRequestSchema>;

export const CreateSupplierBankAccountRequestSchema = z.object({
  supplierId: z.string(),
  bankName: z.string().min(2).max(150),
  accountHolder: z.string().min(2).max(150),
  accountNumber: z.string().min(4).max(50),
  iban: z.string().max(50).nullable().optional(),
  swiftBic: z.string().max(20).nullable().optional(),
  branchCode: z.string().max(50).nullable().optional(),
  currencyId: z.string().nullable().optional(),
  isPrimary: z.boolean().default(false),
});
export type CreateSupplierBankAccountRequest = z.input<typeof CreateSupplierBankAccountRequestSchema>;

export const VerifySupplierBankAccountRequestSchema = z.object({
  bankAccountId: z.string(),
  decision: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().max(1000).optional(),
});
export type VerifySupplierBankAccountRequest = z.infer<typeof VerifySupplierBankAccountRequestSchema>;

export interface SupplierBankAccountDTO {
  id: string;
  supplierId: string;
  bankName: string;
  accountHolder: string;
  accountNumberMasked: string;
  ibanMasked: string | null;
  swiftBic: string | null;
  branchCode: string | null;
  currencyId: string | null;
  currencyCode?: string | null;
  isPrimary: boolean;
  verificationStatus: BankVerificationStatus;
  verifiedByEmployeeName: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface SupplierBankAccountUnmaskedDTO extends SupplierBankAccountDTO {
  accountNumber: string;
  iban: string | null;
}

export interface SupplierFinancialExposureDTO {
  supplierId: string;
  creditLimit: string;
  creditPeriodDays: number;
  totalOpenCommitments: string; // Open approved POs + unbilled receipts
  availableCredit: string;
  isCreditExceeded: boolean;
  creditUtilizationPercent: number;
  unpaidInvoicesTotal: string;
  pendingDeliveriesTotal: string;
}


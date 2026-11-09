/**
 * Supplier Bank Account Zod Validation Schemas
 * Feature: 009-supplier-management (US3: T031)
 * @module modules/suppliers/schemas/supplier-bank.schema
 */

import { z } from 'zod';

export const CreateSupplierBankAccountSchema = z.object({
  supplierId: z.string().min(1, 'Supplier ID is required'),
  bankName: z.string().min(2, 'Bank name must be at least 2 characters').max(150),
  accountHolder: z.string().min(2, 'Account holder name must be at least 2 characters').max(150),
  accountNumber: z.string().min(4, 'Account number must be at least 4 digits').max(50),
  iban: z.string().max(50).nullish(),
  swiftBic: z.string().max(20).nullish(),
  branchCode: z.string().max(50).nullish(),
  currencyId: z.string().nullish(),
  isPrimary: z.boolean().default(false),
});

export const VerifySupplierBankAccountSchema = z.object({
  bankAccountId: z.string().min(1, 'Bank account ID is required'),
  decision: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().max(255).optional(),
});

export type CreateSupplierBankAccountInput = z.infer<typeof CreateSupplierBankAccountSchema>;
export type VerifySupplierBankAccountInput = z.infer<typeof VerifySupplierBankAccountSchema>;


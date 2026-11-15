/**
 * Customer Credit & AR Governance Contracts
 * Feature: 016-sales-management
 */

import { z } from 'zod';

export const UpdateCustomerCreditProfileSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required'),
  creditLimit: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal'),
  paymentTermsDays: z.number().int().min(0).default(30),
  gracePeriodDays: z.number().int().min(0).default(5),
  maxOverdueDaysAllowed: z.number().int().min(0).default(15),
  notes: z.string().max(1000).optional(),
});

export type UpdateCustomerCreditProfileRequest = z.infer<typeof UpdateCustomerCreditProfileSchema>;

export const PlaceCreditHoldSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required'),
  holdReason: z.string().min(5, 'Hold reason is required'),
});

export type PlaceCreditHoldRequest = z.infer<typeof PlaceCreditHoldSchema>;

export const ReleaseCreditHoldSchema = z.object({
  customerId: z.string().min(1, 'Customer ID is required'),
  releaseJustification: z.string().min(5, 'Justification for releasing hold is required'),
});

export type ReleaseCreditHoldRequest = z.infer<typeof ReleaseCreditHoldSchema>;

export interface CustomerCreditStatusDto {
  customerId: string;
  customerName: string;
  creditLimit: string;
  totalOpenInvoicesBalance: string;
  totalCommittedUninvoicedOrders: string;
  totalCreditExposure: string;
  availableCredit: string;
  isCreditHold: boolean;
  creditHoldReason?: string | null;
  overdueDays: number;
  paymentTermsDays: number;
}

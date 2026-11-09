/**
 * Purchasing Settings Zod Validation Schemas
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/schemas/purchasing-settings.schema
 */

import { z } from 'zod';

export const OverReceivingPolicySchema = z.enum([
  'STRICT_PROHIBIT',
  'ALLOW_WITHIN_TOLERANCE',
]);

export const PurchasingSettingsSchema = z.object({
  id: z.string().optional(),
  companyId: z.string(),
  poNumberPrefix: z.string().min(1).max(10).default('PO'),
  receiptNumberPrefix: z.string().min(1).max(10).default('GRN'),
  reversalNumberPrefix: z.string().min(1).max(10).default('REV'),
  allowPartialReceiving: z.boolean().default(true),
  overReceivingPolicy: OverReceivingPolicySchema.default('STRICT_PROHIBIT'),
  overReceivingTolerancePercent: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid percentage')
    .default('0.0000'),
  requireReceiptApproval: z.boolean().default(false),
  defaultPaymentTerms: z.string().max(100).nullable().optional(),
});

export const UpdatePurchasingSettingsSchema = PurchasingSettingsSchema.partial().extend({
  companyId: z.string(),
});

export type PurchasingSettingsInput = z.infer<typeof PurchasingSettingsSchema>;
export type UpdatePurchasingSettingsInput = z.infer<typeof UpdatePurchasingSettingsSchema>;


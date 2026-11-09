/**
 * Supplier Tiered Pricing Zod Validation Schemas
 * Feature: 009-supplier-management (US5: T045)
 * @module modules/suppliers/schemas/supplier-pricing.schema
 */

import { z } from 'zod';
import { Decimal } from 'decimal.js';

export const PriceBreakInputSchema = z
  .object({
    id: z.string().optional(),
    minQuantity: z
      .string()
      .refine((v) => !isNaN(Number(v)) && Number(v) > 0, {
        message: 'Minimum quantity must be greater than zero',
      }),
    maxQuantity: z
      .string()
      .nullish()
      .refine((v) => v === null || v === undefined || (!isNaN(Number(v)) && Number(v) > 0), {
        message: 'Maximum quantity must be greater than zero if specified',
      }),
    unitPrice: z
      .string()
      .refine((v) => !isNaN(Number(v)) && Number(v) > 0, {
        message: 'Price must be strictly positive',
      }),
  })
  .refine(
    (tier) => {
      if (tier.maxQuantity) {
        return new Decimal(tier.maxQuantity).greaterThanOrEqualTo(new Decimal(tier.minQuantity));
      }
      return true;
    },
    {
      message: 'Maximum quantity must be greater than or equal to minimum quantity',
      path: ['maxQuantity'],
    }
  );

export const CreatePriceScheduleSchema = z
  .object({
    supplierProductId: z.string().min(1, 'Supplier product mapping is required'),
    currencyId: z.string().min(1, 'Currency is required'),
    effectiveFrom: z.string().min(1, 'Effective from date is required'),
    effectiveTo: z.string().nullish(),
    priceBreaks: z
      .array(PriceBreakInputSchema)
      .min(1, 'At least one volume pricing tier is required'),
  })
  .refine(
    (data) => {
      if (data.effectiveTo) {
        return new Date(data.effectiveTo) >= new Date(data.effectiveFrom);
      }
      return true;
    },
    {
      message: 'Effective to date must be on or after effective from date',
      path: ['effectiveTo'],
    }
  )
  .refine(
    (data) => {
      // Check for non-overlapping volume quantity breaks
      const sorted = [...data.priceBreaks].sort((a, b) =>
        new Decimal(a.minQuantity).minus(new Decimal(b.minQuantity)).toNumber()
      );

      for (let i = 0; i < sorted.length - 1; i++) {
        const current = sorted[i];
        const next = sorted[i + 1];

        if (!current.maxQuantity) {
          // If current tier has no upper limit, next tier cannot exist
          return false;
        }

        const currentMax = new Decimal(current.maxQuantity);
        const nextMin = new Decimal(next.minQuantity);

        if (nextMin.lessThanOrEqualTo(currentMax)) {
          return false;
        }
      }

      return true;
    },
    {
      message: 'Quantity breaks overlap across volume tiers',
      path: ['priceBreaks'],
    }
  );

export const ApprovePriceScheduleSchema = z.object({
  priceScheduleId: z.string().min(1, 'Price schedule ID is required'),
  decision: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().max(500).optional(),
});

export type PriceBreakInput = z.infer<typeof PriceBreakInputSchema>;
export type CreatePriceScheduleInput = z.infer<typeof CreatePriceScheduleSchema>;
export type ApprovePriceScheduleInput = z.infer<typeof ApprovePriceScheduleSchema>;


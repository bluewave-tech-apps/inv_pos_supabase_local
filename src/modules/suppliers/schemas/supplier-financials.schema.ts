/**
 * Supplier Financials Zod Validation Schemas
 * Feature: 009-supplier-management (US3: T031)
 * @module modules/suppliers/schemas/supplier-financials.schema
 */

import { z } from 'zod'
import { PaymentMode } from '../types/supplier.types'

export const UpdateSupplierFinancialsSchema = z
  .object({
    supplierId: z.string().min(1, 'Supplier ID is required'),
    paymentMode: z.nativeEnum(PaymentMode),
    creditLimit: z.string().refine((val) => !isNaN(Number(val)) && Number(val) >= 0, {
      message: 'Credit limit must be a non-negative number',
    }),
    creditPeriodDays: z.number().int().min(0, 'Credit period must be 0 or greater'),
    creditRating: z.string().max(20).nullish(),
    paymentTerms: z.string().max(100).nullish(),
  })
  .refine(
    (data) => {
      if (data.paymentMode === PaymentMode.CASH) {
        return Number(data.creditLimit) === 0 && data.creditPeriodDays === 0
      }
      return true
    },
    {
      message:
        'Suppliers with CASH payment mode cannot have a positive credit limit or credit period',
      path: ['creditLimit'],
    },
  )

export type UpdateSupplierFinancialsInput = z.infer<typeof UpdateSupplierFinancialsSchema>

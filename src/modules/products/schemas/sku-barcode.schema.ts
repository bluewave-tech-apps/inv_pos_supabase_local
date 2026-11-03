import { z } from 'zod'

export const BarcodeTypeEnum = z.enum(['EAN13', 'UPC_A', 'CODE128', 'QR_CODE'])
export type BarcodeType = z.infer<typeof BarcodeTypeEnum>

export const ChangeSkuInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  newSku: z
    .string()
    .trim()
    .min(2, 'SKU must be at least 2 characters')
    .max(50, 'SKU cannot exceed 50 characters')
    .regex(/^[A-Z0-9_-]+$/i, 'SKU can only contain letters, numbers, hyphens, and underscores'),
  changeReason: z
    .string()
    .trim()
    .min(5, 'A reason of at least 5 characters is mandatory for audit trail')
    .max(500),
})
export type ChangeSkuInput = z.infer<typeof ChangeSkuInputSchema>

export const AddBarcodeSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  barcode: z
    .string()
    .trim()
    .min(3, 'Barcode must be at least 3 characters')
    .max(80, 'Barcode cannot exceed 80 characters'),
  barcodeType: BarcodeTypeEnum.default('EAN13'),
  uomId: z.string().regex(/^\d+$/).optional().nullable(),
  isPrimary: z.boolean().optional(),
})
export type AddBarcode = z.infer<typeof AddBarcodeSchema>

export const RemoveBarcodeSchema = z.object({
  barcodeId: z.string().regex(/^\d+$/, 'Invalid barcode ID'),
})
export type RemoveBarcode = z.infer<typeof RemoveBarcodeSchema>

export const ResolveBarcodeSchema = z.object({
  barcode: z.string().trim().min(1, 'Barcode string is required').max(80),
})
export type ResolveBarcode = z.infer<typeof ResolveBarcodeSchema>

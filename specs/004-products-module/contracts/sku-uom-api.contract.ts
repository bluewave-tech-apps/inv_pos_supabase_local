/**
 * Products Module API Contract — SKU Governance, Barcodes & Unit Conversions
 * Feature: 004-products-module
 * @module specs/004-products-module/contracts/sku-uom-api.contract
 */

import { z } from 'zod'

// =============================================================================
// SKU GOVERNANCE SCHEMAS & TYPES
// =============================================================================

export const ChangeSkuInputSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  newSku: z.string().min(2).max(50),
  changeReason: z.string().min(5).max(500),
})
export type ChangeSkuInput = z.infer<typeof ChangeSkuInputSchema>

export interface SkuHistoryItemDto {
  id: string
  productId: string
  variantId?: string | null
  sku: string
  normalizedSku: string
  isCurrent: boolean
  effectiveFrom: string
  effectiveTo?: string | null
  changeReason?: string | null
  changedByEmployeeId?: string | null
  changedByEmployeeName?: string | null
  createdAt: string
}

// =============================================================================
// BARCODE SCHEMAS & TYPES
// =============================================================================

export const BarcodeTypeEnum = z.enum(['EAN13', 'UPC_A', 'CODE128', 'QR_CODE'])
export type BarcodeType = z.infer<typeof BarcodeTypeEnum>

export const AddBarcodeSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  barcode: z.string().min(3).max(80),
  barcodeType: BarcodeTypeEnum.default('EAN13'),
  uomId: z.string().regex(/^\d+$/).optional().nullable(),
  isPrimary: z.boolean().default(false),
})
export type AddBarcode = z.infer<typeof AddBarcodeSchema>

export interface BarcodeDto {
  id: string
  productId: string
  variantId?: string | null
  barcode: string
  barcodeType: BarcodeType
  uomId?: string | null
  uomName?: string | null
  isPrimary: boolean
  isActive: boolean
  createdAt: string
}

export interface BarcodeResolutionResultDto {
  matched: boolean
  productId: string
  productCode: string
  productName: string
  variantId?: string | null
  variantName?: string | null
  sku: string
  barcode: string
  barcodeType: BarcodeType
  uomId: string
  uomName: string
  conversionFactorToBase: string
}

// =============================================================================
// UNIT CONVERSION SCHEMAS & TYPES
// =============================================================================

export const AddUnitConversionSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  variantId: z.string().regex(/^\d+$/).optional().nullable(),
  fromUomId: z.string().regex(/^\d+$/),
  toUomId: z.string().regex(/^\d+$/),
  conversionFactor: z.string().regex(/^\d+(\.\d{1,12})?$/, 'Must be positive decimal with up to 12 decimal places'),
})
export type AddUnitConversion = z.infer<typeof AddUnitConversionSchema>

export interface UnitConversionDto {
  id: string
  productId: string
  variantId?: string | null
  fromUomId: string
  fromUomName: string
  fromUomSymbol?: string | null
  toUomId: string
  toUomName: string
  toUomSymbol?: string | null
  conversionFactor: string
  isActive: boolean
}

// =============================================================================
// SERVICE INTERFACE CONTRACT
// =============================================================================

export interface ISkuUomApiService {
  /** Change product or variant SKU, checking historical collisions and writing audit trail */
  changeSku(input: ChangeSkuInput): Promise<{ success: boolean; newSku: string; historyRecordId: string }>

  /** Retrieve full immutable SKU history for a product or variant */
  getSkuHistory(productId: string, variantId?: string): Promise<SkuHistoryItemDto[]>

  /** Add a scannable barcode; enforces uniqueness and primary designation */
  addBarcode(input: AddBarcode): Promise<BarcodeDto>

  /** Remove or deactivate a barcode */
  removeBarcode(barcodeId: string): Promise<{ success: boolean }>

  /** High-speed POS / Scanner barcode resolution (< 200ms) */
  resolveBarcode(barcode: string): Promise<BarcodeResolutionResultDto>

  /** Configure a packaging unit conversion ratio */
  addUnitConversion(input: AddUnitConversion): Promise<UnitConversionDto>

  /** List all active unit conversions for a product / variant */
  getUnitConversions(productId: string, variantId?: string): Promise<UnitConversionDto[]>

  /** Convert packaging quantity to base unit quantity without rounding drift */
  calculateBaseQuantity(productId: string, fromUomId: string, quantity: string, variantId?: string): Promise<{ baseQuantity: string; baseUomId: string }>
}


import { z } from 'zod'
import { ProductTypeEnum } from './product.schema'

export const ImportRowSchema = z.object({
  productCode: z.string().trim().min(2, 'Product code is required').max(40),
  name: z.string().trim().min(2, 'Product name is required').max(200),
  nameAr: z.string().trim().max(200).optional().nullable(),
  categoryCode: z.string().trim().min(1, 'Category code is required').max(40),
  brandCode: z.string().trim().max(40).optional().nullable(),
  productType: ProductTypeEnum.default('STOCKABLE'),
  primarySku: z.string().trim().min(2, 'Primary SKU is required').max(50),
  baseUomCode: z.string().trim().min(1, 'Base UOM code is required').max(20),
})
export type ImportRow = z.infer<typeof ImportRowSchema>

export const ValidateImportInputSchema = z.object({
  csvContent: z.string().min(1, 'CSV content is empty'),
})
export type ValidateImportInput = z.infer<typeof ValidateImportInputSchema>

export const ExecuteImportSchema = z.object({
  rows: z.array(ImportRowSchema).min(1, 'At least one valid row must be selected for import'),
  autoActivate: z.boolean().default(false),
})
export type ExecuteImport = z.infer<typeof ExecuteImportSchema>

export const ExportCatalogFilterSchema = z.object({
  format: z.enum(['csv', 'json']).default('csv'),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
})
export type ExportCatalogFilter = z.infer<typeof ExportCatalogFilterSchema>


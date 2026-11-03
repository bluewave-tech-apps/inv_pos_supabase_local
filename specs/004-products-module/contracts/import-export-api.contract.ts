/**
 * Products Module API Contract — Bulk Import, Dry-Run Validation & Catalog Export
 * Feature: 004-products-module
 * @module specs/004-products-module/contracts/import-export-api.contract
 */

import { z } from 'zod'

// =============================================================================
// IMPORT SCHEMAS & TYPES
// =============================================================================

export interface ImportRowValidationError {
  rowNumber: number
  field: string
  value: unknown
  message: string
}

export interface DryRunValidationResultDto {
  totalRows: number
  validRowsCount: number
  invalidRowsCount: number
  errors: ImportRowValidationError[]
  isValid: boolean
  previewRows: Array<{
    rowNumber: number
    productCode: string
    name: string
    categoryCode: string
    baseUomCode: string
    primarySku: string
    status: 'VALID' | 'ERROR'
    errorCount: number
  }>
}

export const ExecuteImportSchema = z.object({
  importBatchToken: z.string().uuid(),
  autoActivate: z.boolean().default(false),
})
export type ExecuteImport = z.infer<typeof ExecuteImportSchema>

export interface ImportExecutionSummaryDto {
  success: boolean
  createdCount: number
  failedCount: number
  batchId: string
  durationMs: number
}

// =============================================================================
// EXPORT SCHEMAS & TYPES
// =============================================================================

export const ExportCatalogFilterSchema = z.object({
  format: z.enum(['csv', 'xlsx']).default('csv'),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  includeCostPrice: z.boolean().default(false),
})
export type ExportCatalogFilter = z.infer<typeof ExportCatalogFilterSchema>

// =============================================================================
// SERVICE INTERFACE CONTRACT
// =============================================================================

export interface IImportExportApiService {
  /** Upload CSV/Excel and run non-destructive dry-run validation without committing */
  validateImportFile(fileBuffer: Uint8Array, fileName: string): Promise<DryRunValidationResultDto>

  /** Commit previously validated import batch atomically */
  executeImport(input: ExecuteImport): Promise<ImportExecutionSummaryDto>

  /** Generate export file with column masking based on user permissions */
  exportCatalog(filter: ExportCatalogFilter): Promise<{ downloadUrl: string; rowCount: number }>
}


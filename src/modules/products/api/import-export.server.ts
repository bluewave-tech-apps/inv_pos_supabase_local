import { createServerFn } from '@tanstack/react-start'
import {
  ValidateImportInputSchema,
  ExecuteImportSchema,
  ExportCatalogFilterSchema,
} from '../schemas/import-export.schema'
import { ImportExportService } from '../services/import-export.service'
import { getTenantContext } from './tenant-context.server'
import type { DryRunValidationResultDto, ImportExecutionSummaryDto } from '../types/products.types'

export const validateImportFileServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ValidateImportInputSchema.parse(data))
  .handler(async ({ data }): Promise<DryRunValidationResultDto> => {
    const { companyId } = await getTenantContext()
    return ImportExportService.validateImport(companyId, data.csvContent)
  })

export const executeImportServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ExecuteImportSchema.parse(data))
  .handler(async ({ data }): Promise<ImportExecutionSummaryDto> => {
    const { companyId, employeeId } = await getTenantContext()
    return ImportExportService.executeImport(companyId, employeeId, data)
  })

export const exportCatalogServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ExportCatalogFilterSchema.parse(data))
  .handler(async ({ data }): Promise<{ csvContent: string; rowCount: number }> => {
    const { companyId } = await getTenantContext()
    return ImportExportService.exportCatalog(companyId, data)
  })


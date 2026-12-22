import { createServerFn } from '@tanstack/react-start'
import {
  ValidateImportInputSchema,
  ExecuteImportSchema,
  ExportCatalogFilterSchema,
} from '../schemas/import-export.schema'
import { ImportExportService } from '../services/import-export.service'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import type {
  DryRunValidationResultDto,
  ImportExecutionSummaryDto,
  ExportCatalogResultDto,
  ExportCatalogCountDto,
} from '../types/products.types'

export const validateImportFileServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ValidateImportInputSchema.parse(data))
  .handler(async ({ data }): Promise<DryRunValidationResultDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.import', 'products.import'],
      isMutation: true,
    })
    return ImportExportService.validateImport(companyId, data.csvContent)
  })

export const executeImportServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ExecuteImportSchema.parse(data))
  .handler(async ({ data }): Promise<ImportExecutionSummaryDto> => {
    const { companyId, employeeId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.import', 'products.import'],
      isMutation: true,
    })
    return ImportExportService.executeImport(companyId, employeeId, data)
  })

export const countExportProductsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ExportCatalogFilterSchema.parse(data))
  .handler(async ({ data }): Promise<ExportCatalogCountDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.view', 'products.import'],
      isMutation: false,
    })
    return ImportExportService.countExportProducts(companyId, data)
  })

export const exportCatalogServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ExportCatalogFilterSchema.parse(data))
  .handler(async ({ data }): Promise<ExportCatalogResultDto> => {
    const { companyId } = await requireAuthenticatedContext({
      requiredPermission: ['products.product.view', 'products.import'],
      isMutation: true,
    })
    return ImportExportService.exportCatalog(companyId, data)
  })


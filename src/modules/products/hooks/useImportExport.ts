import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  validateImportFileServerFn,
  executeImportServerFn,
  countExportProductsServerFn,
  exportCatalogServerFn,
} from '../api/import-export.server'
import type { ValidateImportInput, ExecuteImport, ExportCatalogFilter } from '../schemas/import-export.schema'
import { productKeys } from './useProducts'

export const importExportKeys = {
  all: ['products', 'import-export'] as const,
  exportCount: (filter: ExportCatalogFilter) =>
    [...importExportKeys.all, 'export-count', filter] as const,
}

export function useValidateImportFile() {
  return useMutation({
    mutationFn: (data: ValidateImportInput) => validateImportFileServerFn({ data }),
  })
}

export function useExecuteImport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: ExecuteImport) => executeImportServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}

export function useExportProductCount(filter: ExportCatalogFilter, enabled = true) {
  return useQuery({
    queryKey: importExportKeys.exportCount(filter),
    queryFn: () => countExportProductsServerFn({ data: filter }),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
}

export function useExportCatalog() {
  return useMutation({
    mutationFn: (data: ExportCatalogFilter) => exportCatalogServerFn({ data }),
  })
}


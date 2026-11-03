import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  validateImportFileServerFn,
  executeImportServerFn,
  exportCatalogServerFn,
} from '../api/import-export.server'
import type { ValidateImportInput, ExecuteImport, ExportCatalogFilter } from '../schemas/import-export.schema'
import { productKeys } from './useProducts'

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

export function useExportCatalog() {
  return useMutation({
    mutationFn: (data: ExportCatalogFilter) => exportCatalogServerFn({ data }),
  })
}


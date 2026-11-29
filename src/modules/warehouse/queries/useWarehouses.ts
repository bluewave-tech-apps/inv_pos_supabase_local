import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  listWarehousesServerFn,
  getWarehouseByIdServerFn,
  checkWarehouseUsageServerFn,
  listWarehouseTypesServerFn,
  listWarehouseStatusesServerFn,
  createWarehouseServerFn,
  updateWarehouseServerFn,
  softDeleteWarehouseServerFn,
} from '../api/warehouse.server'
import type { WarehouseDetailDTO, WarehouseListItemDTO, WarehouseUsageBreakdown } from '../types/warehouse.types'

export const WAREHOUSE_KEYS = {
  all: ['warehouses'] as const,
  list: () => [...WAREHOUSE_KEYS.all, 'list'] as const,
  detail: (id: string) => [...WAREHOUSE_KEYS.all, 'detail', id] as const,
  usage: (id: string) => [...WAREHOUSE_KEYS.all, 'usage', id] as const,
  types: () => [...WAREHOUSE_KEYS.all, 'types'] as const,
  statuses: () => [...WAREHOUSE_KEYS.all, 'statuses'] as const,
}

export function useWarehouses(enabled = true) {
  return useQuery<WarehouseListItemDTO[]>({
    queryKey: WAREHOUSE_KEYS.list(),
    queryFn: () => listWarehousesServerFn({}),
    enabled,
  })
}

export function useWarehouseDetail(warehouseId: string | null, enabled = true) {
  return useQuery<WarehouseDetailDTO>({
    queryKey: WAREHOUSE_KEYS.detail(warehouseId ?? ''),
    queryFn: () => getWarehouseByIdServerFn({ data: { warehouseId: warehouseId! } }),
    enabled: Boolean(warehouseId) && enabled,
  })
}

export function useWarehouseUsage(warehouseId: string | null, enabled = true) {
  return useQuery<WarehouseUsageBreakdown>({
    queryKey: WAREHOUSE_KEYS.usage(warehouseId ?? ''),
    queryFn: () => checkWarehouseUsageServerFn({ data: { warehouseId: warehouseId! } }),
    enabled: Boolean(warehouseId) && enabled,
  })
}

export function useWarehouseTypes(enabled = true) {
  return useQuery({
    queryKey: WAREHOUSE_KEYS.types(),
    queryFn: () => listWarehouseTypesServerFn({ data: true }),
    enabled,
  })
}

export function useWarehouseStatuses(enabled = true) {
  return useQuery({
    queryKey: WAREHOUSE_KEYS.statuses(),
    queryFn: () => listWarehouseStatusesServerFn({ data: { includeSystemDeleted: false } }),
    enabled,
  })
}

export interface WarehouseMutationPayload {
  branchId: string
  warehouseCode: string
  name: string
  warehouseTypeId: number
  warehouseStatusId: number
  description?: string | null
  allowNegativeStock: boolean
  isCentral: boolean
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  return useMutation({
    mutationFn: (payload: WarehouseMutationPayload) =>
      createWarehouseServerFn({
        data: {
          ...payload,
          warehouseCode: payload.warehouseCode.trim().toUpperCase(),
          name: payload.name.trim(),
          description: payload.description ? payload.description.trim() : null,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WAREHOUSE_KEYS.all })
      toast.success(
        t('lookups.pages.warehouses.toastCreated', 'Warehouse created successfully')
      )
    },
    onError: (err: any) => {
      toast.error(
        err?.message ||
          t('lookups.pages.warehouses.errorCreate', 'Failed to create warehouse')
      )
    },
  })
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  return useMutation({
    mutationFn: (payload: WarehouseMutationPayload & { warehouseId: string }) =>
      updateWarehouseServerFn({
        data: {
          ...payload,
          warehouseCode: payload.warehouseCode.trim().toUpperCase(),
          name: payload.name.trim(),
          description: payload.description ? payload.description.trim() : null,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WAREHOUSE_KEYS.all })
      toast.success(
        t('lookups.pages.warehouses.toastUpdated', 'Warehouse updated successfully')
      )
    },
    onError: (err: any) => {
      toast.error(
        err?.message ||
          t('lookups.pages.warehouses.errorUpdate', 'Failed to update warehouse')
      )
    },
  })
}

export function useSoftDeleteWarehouse() {
  const queryClient = useQueryClient()
  const { t } = useTranslation()

  return useMutation({
    mutationFn: (payload: { warehouseId: string; reason?: string | null }) =>
      softDeleteWarehouseServerFn({
        data: {
          warehouseId: payload.warehouseId,
          reason: payload.reason ? payload.reason.trim() : null,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WAREHOUSE_KEYS.all })
      toast.success(
        t('lookups.pages.warehouses.toastDeleted', 'Warehouse marked as deleted')
      )
    },
    onError: (err: any) => {
      toast.error(
        err?.message ||
          t('lookups.pages.warehouses.errorDelete', 'Failed to delete warehouse')
      )
    },
  })
}

/**
 * TanStack Query Hook for Inventory Audit Logs
 * Feature: 006-inventory-items-tracking (US8 / T068)
 */

import { useQuery } from '@tanstack/react-query'
import { getInventoryAuditLogsServerFn } from '../api/inventory-audit.server'
import type { ListInventoryAuditLogsInput } from '../schemas/inventory-audit.schema'
import type { InventoryAuditLogPageDto } from '../types/inventory-audit.types'

export const inventoryAuditKeys = {
  all: ['inventory-audit'] as const,
  list: (filters?: ListInventoryAuditLogsInput) =>
    [...inventoryAuditKeys.all, 'list', filters ?? {}] as const,
}

export function useInventoryAuditLogsQuery(filters?: ListInventoryAuditLogsInput) {
  return useQuery<InventoryAuditLogPageDto>({
    queryKey: inventoryAuditKeys.list(filters),
    queryFn: () => getInventoryAuditLogsServerFn({ data: filters ?? {} }),
  })
}

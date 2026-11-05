/**
 * Inventory Audit Log Query Schemas
 * Feature: 006-inventory-items-tracking (US8 / T065)
 */

import { z } from 'zod'

export const ListInventoryAuditLogsSchema = z.object({
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  action: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
})
export type ListInventoryAuditLogsInput = z.input<typeof ListInventoryAuditLogsSchema>
export type ListInventoryAuditLogsOutput = z.infer<typeof ListInventoryAuditLogsSchema>

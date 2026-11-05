/**
 * Inventory Audit Log Types
 * Feature: 006-inventory-items-tracking (US8 / T065)
 */

export interface InventoryAuditLogDto {
  id: string
  companyId: string
  entityType: string
  entityId: string
  action: string
  previousData: Record<string, any> | null
  newData: Record<string, any>
  actorEmployeeName: string | null
  ipAddress: string | null
  changeReason: string | null
  createdAt: string
}

export interface InventoryAuditLogPageDto {
  logs: InventoryAuditLogDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

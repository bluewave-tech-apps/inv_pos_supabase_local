export interface SystemMetrics {
  totalRevenue: number
  totalOrders: number
  activeStockSKUs: number
  pendingOutboxEvents: number
  systemHealth: 'HEALTHY' | 'DEGRADED' | 'CRITICAL'
  postgresPoolConnections: number
}

export interface AuditLogItem {
  id: string
  action: string
  userId: string
  details: string
  createdAt: string
}

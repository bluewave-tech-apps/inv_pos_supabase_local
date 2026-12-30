/**
 * Inventory Audit Log Server Functions
 * Feature: 006-inventory-items-tracking (US8 / T067)
 */

import { createServerFn } from '@tanstack/react-start'
import { getTenantContext } from '@/modules/products/api/tenant-context.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import { ListInventoryAuditLogsSchema } from '../schemas/inventory-audit.schema'
import { queryInventoryAuditLogs } from '../services/inventory-audit-query.service'

export const getInventoryAuditLogsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ListInventoryAuditLogsSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext()
    await authorizeOperation({
      requiredPermission: 'inventory.audit.view',
      employeeId: ctx.employeeId?.toString(),
      throwOnDenied: true,
    })
    return queryInventoryAuditLogs(ctx.companyId, data)
  })


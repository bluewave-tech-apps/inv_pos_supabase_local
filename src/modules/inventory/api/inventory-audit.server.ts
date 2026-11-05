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
    await authorizeOperation({
      requiredPermission: 'inventory.audit.view',
      throwOnDenied: false,
    })
    const ctx = await getTenantContext()
    return queryInventoryAuditLogs(ctx.companyId, data)
  })


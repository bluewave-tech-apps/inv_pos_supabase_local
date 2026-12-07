/**
 * Integration Tests: POS Terminal Channel Lock (Scenario A) & Sales Order Channel Authorization (T014)
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { PosSalesService } from '@/modules/pos/services/pos-sales.service'
import { SalesOrderService } from '@/modules/sales/services/sales-order.service'
import {
  SalesChannelResolutionError,
  salesChannelResolutionService,
} from '@/modules/sales-channels/services/sales-channel-resolution.service'
import { prisma } from '@/lib/db/prisma'
import { createTestUuid } from './test-helpers'

describe('US1: Channel Authorization & POS Terminal Lock (T014)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('Scenario A: blocks POS cashier from switching terminal channel to an unauthorized channel', async () => {
    const posChannelId = createTestUuid()
    const b2bChannelId = createTestUuid()

    vi.spyOn(prisma.salesInvoice, 'findUnique').mockResolvedValue(null)
    vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: any) => {
      const tx = {
        salesInvoice: { findFirst: async () => null, findUnique: async () => null },
        posTerminal: {
          findUnique: async () => ({
            id: 'TERM-1',
            terminalCode: 'POS-01',
            companyId: 1n,
            branchId: 1n,
            storeId: 'STORE-1',
            assignedWarehouseId: 1n,
            salesChannelId: posChannelId,
            isActive: true,
            status: 'ACTIVE',
            deletedAt: null,
          }),
        },
        posSession: {
          findUnique: async () => ({
            id: 10n,
            terminalId: 'TERM-1',
            cashierEmployeeId: 5n,
            registerSessionId: null,
            status: 'OPEN',
            cashierEmployee: { id: 5n, firstName: 'Cashier', lastName: 'One' },
          }),
        },
        salesChannel: {
          findMany: async () => [
            {
              id: posChannelId,
              code: 'POS',
              name: 'POS Retail',
              status: 'ACTIVE',
              deactivatedAt: null,
              channelType: { code: 'POS', promotionChannelMap: 'POS' },
            },
            {
              id: b2bChannelId,
              code: 'B2B_WHOLESALE',
              name: 'B2B Wholesale',
              status: 'ACTIVE',
              deactivatedAt: null,
              channelType: { code: 'B2B_WHOLESALE', promotionChannelMap: 'B2B_WHOLESALE' },
            },
          ],
          findFirst: async ({ where }: any) => ({
            id: where.id,
            code: where.id === posChannelId ? 'POS' : 'B2B_WHOLESALE',
            status: 'ACTIVE',
            deactivatedAt: null,
          }),
        },
        employee: {
          findUnique: async () => ({ id: 5n, status: 'ACTIVE', defaultSalesChannelId: posChannelId }),
        },
        company: {
          findUnique: async () => ({ id: 1n, defaultSalesChannelId: posChannelId }),
        },
        employeeRoleAssignment: {
          findMany: async () => [
            {
              role: {
                id: createTestUuid(),
                key: 'pos_cashier',
                name: 'POS Cashier',
                isActive: true,
                defaultSalesChannelId: posChannelId,
                channelPriority: 10,
                rolePermissions: [{ permission: { key: 'pos.sale.create' } }],
              },
            },
          ],
        },
        employeeSalesChannel: { findMany: async () => [] },
        roleSalesChannel: { findMany: async () => [] },
      }
      return cb(tx)
    })

    const service = new PosSalesService()

    await expect(
      service.executeCheckout(
        {
          posTerminalId: 'TERM-1',
          posSessionId: '10',
          salesChannelId: b2bChannelId,
          idempotencyKey: `idem-${Date.now()}`,
          items: [
            {
              inventoryItemId: '1',
              unitOfMeasureId: '1',
              quantity: '1',
              unitPrice: '100.00',
            },
          ],
          payments: [{ paymentMethod: 'CASH', amount: '100.00' }],
        },
        '5'
      )
    ).rejects.toThrow(/POS_CHANNEL_SWITCH_FORBIDDEN|locked to sales channel/i)
  })

  it('rejects Sales Order creation when employee submits an unauthorized salesChannelId', async () => {
    const unauthorizedChannelId = createTestUuid()

    vi.spyOn(prisma.branch, 'findUniqueOrThrow').mockResolvedValue({
      id: 1n,
      companyId: 1n,
      name: 'Main Branch',
      company: { id: 1n, defaultCurrencyId: 1 },
    } as any)

    vi.spyOn(prisma.customer, 'findFirst').mockResolvedValue({
      id: 100n,
      companyId: 1n,
      isActive: true,
    } as any)

    vi.spyOn(salesChannelResolutionService, 'assertUserChannelAccess').mockRejectedValue(
      new SalesChannelResolutionError(
        'UNAUTHORIZED_SALES_CHANNEL: Employee is not authorized for this channel.',
        'UNAUTHORIZED_SALES_CHANNEL'
      )
    )

    const orderService = new SalesOrderService()
    await expect(
      orderService.createSalesOrder(
        {
          companyId: '1',
          branchId: '1',
          customerId: '100',
          salesChannelId: unauthorizedChannelId,
          lines: [
            {
              inventoryItemId: '1',
              warehouseId: '1',
              orderedQuantity: '1',
              unitPrice: '100.00',
            },
          ],
        } as any,
        '10'
      )
    ).rejects.toThrow(/UNAUTHORIZED_SALES_CHANNEL/i)
  })
})

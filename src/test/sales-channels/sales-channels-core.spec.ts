/**
 * Unit & Integration Tests: Sales Channels Core, Extensible Types, Approvals & Settings (T020 / US1)
 * Feature: 015-sales-channels-management
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { salesChannelApprovalService } from '@/modules/sales-channels/services/sales-channel-approval.service'
import { salesChannelAuditService } from '@/modules/sales-channels/services/sales-channel-audit.service'
import { salesChannelSettingsService } from '@/modules/sales-channels/services/sales-channel-settings.service'
import { salesChannelService } from '@/modules/sales-channels/services/sales-channel.service'

describe('US1: Sales Channels Registry, Types, Approvals & Settings', () => {
  const suffix = `${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`

  let companyId: bigint
  let branchId: bigint
  let currencyId: number
  let requesterEmpId: bigint
  let approverEmpId: bigint
  let customerId: bigint
  let createdPolicyId: string | null = null

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const [branch, currency, role] = await Promise.all([
      prisma.branch.findFirstOrThrow({ where: { companyId, isActive: true } }),
      prisma.currency.findFirstOrThrow({ where: { isActive: true } }),
      prisma.role.findFirstOrThrow({ where: { key: 'channel_manager' } }),
    ])
    branchId = branch.id
    currencyId = currency.id

    const [emp1, emp2, customer] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `SC1-${suffix}`,
          firstName: 'Omar',
          lastName: 'ChannelRequester',
          email: `omar.req.${suffix}@channels.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `SC2-${suffix}`,
          firstName: 'Laila',
          lastName: 'ChannelApprover',
          email: `laila.app.${suffix}@channels.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.customer.create({
        data: {
          companyId,
          customerCode: `SC-CUST-${suffix}`,
          name: `US1 Test Customer ${suffix}`,
          isActive: true,
          individualDetails: {
            create: { firstName: 'Sales', lastName: `Channel ${suffix}` },
          },
        },
      }),
    ])

    requesterEmpId = emp1.id
    approverEmpId = emp2.id
    customerId = customer.id

    await prisma.employeeRoleAssignment.createMany({
      data: [
        {
          employeeId: requesterEmpId,
          roleId: role.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
        {
          employeeId: approverEmpId,
          roleId: role.id,
          scopeType: 'COMPANY',
          status: 'ACTIVE',
        },
      ],
    })
  })

  afterAll(async () => {
    if (createdPolicyId) {
      await prisma.approvalPolicy.updateMany({
        where: { id: createdPolicyId },
        data: { isActive: false },
      })
    }
  })

  it('seeds all 8 system channel types, supports custom type creation without schema changes, and blocks mutating system types', async () => {
    const types = await salesChannelService.listChannelTypes(companyId)
    const codes = types.map((t) => t.code)
    for (const expected of [
      'POS',
      'E_COMMERCE',
      'MOBILE_APP',
      'MARKETPLACE',
      'B2B',
      'SOCIAL_COMMERCE',
      'CALL_CENTER',
      'DIRECT_SALES',
    ]) {
      expect(codes).toContain(expected)
    }

    const posType = types.find((t) => t.code === 'POS')!
    expect(posType.isSystem).toBe(true)

    await expect(
      salesChannelService.updateChannelType({
        companyId,
        actorEmployeeId: requesterEmpId,
        data: { channelTypeId: posType.id, name: 'Tampered POS' },
      })
    ).rejects.toThrow(/SYSTEM_TYPE_IMMUTABLE/)

    // DB trigger defense-in-depth check
    await expect(
      prisma.salesChannelType.update({
        where: { id: posType.id },
        data: { name: 'Raw Tamper' },
      })
    ).rejects.toThrow()

    const customType = await salesChannelService.createChannelType({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        code: `WHOLESALE_${suffix.toUpperCase()}`,
        name: 'Custom Kiosk / Wholesale Desk',
        nameAr: 'نقطة بيع جملة مخصصة',
        defaultIsInternal: true,
        promotionChannelMap: 'B2B_WHOLESALE',
      },
    })
    expect(customType.isSystem).toBe(false)
    expect(customType.promotionChannelMap).toBe('B2B_WHOLESALE')

    const updatedCustom = await salesChannelService.updateChannelType({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        channelTypeId: customType.id,
        name: 'Custom Kiosk Updated',
      },
    })
    expect(updatedCustom.name).toBe('Custom Kiosk Updated')
  })

  it('creates unique E_COMMERCE channel with initialized defaults, validates settings & order rules, and prevents duplicate codes', async () => {
    const code = `WEB_SHOP_${suffix.toUpperCase()}`
    const created = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        code,
        name: 'Main E-Commerce Storefront',
        nameAr: 'المتجر الإلكتروني الرئيسي',
        channelTypeCode: 'E_COMMERCE',
        defaultCurrencyId: currencyId,
        status: 'DRAFT',
      },
    })

    expect(created.code).toBe(code)
    expect(created.status).toBe('DRAFT')
    expect(created.isInternal).toBe(false)
    expect(created.settings).not.toBeNull()
    expect(created.orderSettings).not.toBeNull()
    expect(created.inventoryPolicy?.allowNegativeStock).toBe(false)

    await expect(
      salesChannelService.createChannel({
        companyId,
        actorEmployeeId: requesterEmpId,
        data: {
          code,
          name: 'Duplicate Storefront',
          channelTypeCode: 'E_COMMERCE',
          defaultCurrencyId: currencyId,
        },
      })
    ).rejects.toMatchObject({ code: 'DUPLICATE_CHANNEL_CODE' })

    // Invalid guest + requireCustomer both true
    await expect(
      salesChannelSettingsService.upsertSettings({
        companyId,
        actorEmployeeId: requesterEmpId,
        data: {
          channelId: created.id,
          allowGuestCheckout: true,
          requireCustomer: true,
        },
      })
    ).rejects.toThrow(/allowGuestCheckout and requireCustomer/)

    // Invalid min > max
    await expect(
      salesChannelSettingsService.upsertSettings({
        companyId,
        actorEmployeeId: requesterEmpId,
        data: {
          channelId: created.id,
          allowGuestCheckout: true,
          requireCustomer: false,
          minimumOrderAmount: '200.00',
          maximumOrderAmount: '100.00',
        },
      })
    ).rejects.toThrow(/minimumOrderAmount/)

    const savedSettings = await salesChannelSettingsService.upsertSettings({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        channelId: created.id,
        allowGuestCheckout: true,
        requireCustomer: false,
        allowDiscount: true,
        allowReturns: true,
        allowBackorders: false,
        minimumOrderAmount: '10.0000',
        maximumOrderAmount: '5000.0000',
      },
    })
    expect(savedSettings.allowGuestCheckout).toBe(true)
    expect(savedSettings.minimumOrderAmount).toBe('10')

    const savedOrderSettings = await salesChannelSettingsService.upsertOrderSettings({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        channelId: created.id,
        requirePaymentBeforeConfirmation: true,
        reservationPolicy: 'RESERVE_ON_CHECKOUT',
        reservationExpiryMinutes: 45,
        allowPartialFulfillment: false,
        allowOrderCancellation: true,
        autoConfirmOrders: false,
        shipmentTriggerStage: 'ON_PAYMENT_CAPTURED',
      },
    })
    expect(savedOrderSettings.reservationPolicy).toBe('RESERVE_ON_CHECKOUT')
    expect(savedOrderSettings.shipmentTriggerStage).toBe('ON_PAYMENT_CAPTURED')
  })

  it('enforces ApprovalPolicy dual-control pending hold on channel activation and rejects self-approval', async () => {
    const policy = await prisma.approvalPolicy.create({
      data: {
        documentType: 'ACTIVATE_CHANNEL',
        name: `Dual Control Channel Activation ${suffix}`,
        requiredPermissionKey: 'sales_channels.activate',
        allowSelfApproval: false,
        isActive: true,
      },
    })
    createdPolicyId = policy.id

    const channel = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        code: `APPR_CH_${suffix.toUpperCase()}`,
        name: 'Approval Gated Channel',
        channelTypeCode: 'MARKETPLACE',
        defaultCurrencyId: currencyId,
        status: 'DRAFT',
      },
    })

    const transition = await salesChannelService.activateChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: { channelId: channel.id, reason: 'Ready for commercial go-live' },
    })

    expect(transition.status).toBe('PENDING_APPROVAL')
    expect(transition.channel.status).toBe('DRAFT')
    expect(transition.approvalRequest?.status).toBe('PENDING')

    const reqId = transition.approvalRequest!.id

    // Self-approval strictly forbidden
    await expect(
      salesChannelApprovalService.decideApprovalRequest({
        companyId,
        approverEmployeeId: requesterEmpId,
        data: {
          approvalRequestId: reqId,
          decision: 'APPROVED',
          decisionNotes: 'Trying self approve',
        },
      })
    ).rejects.toThrow(/Separation of duties/i)

    // Second qualified approver approves cleanly
    const approved = await salesChannelApprovalService.decideApprovalRequest({
      companyId,
      approverEmployeeId: approverEmpId,
      data: {
        approvalRequestId: reqId,
        decision: 'APPROVED',
        decisionNotes: 'Verified settings and catalog readiness',
      },
    })

    expect(approved.status).toBe('APPROVED')
    expect(approved.appliedAt).not.toBeNull()

    const refreshed = await salesChannelService.getChannelDetail(companyId, channel.id)
    expect(refreshed.status).toBe('ACTIVE')

    const approvalActions = await prisma.approvalAction.findMany({
      where: { documentType: 'ACTIVATE_CHANNEL', documentId: reqId },
    })
    expect(approvalActions).toHaveLength(1)
    expect(approvalActions[0]?.action).toBe('APPROVED')

    await prisma.approvalPolicy.update({
      where: { id: policy.id },
      data: { isActive: false },
    })
    createdPolicyId = null
  })

  it('allows deleting unused DRAFT channels while blocking deleting channels linked to historical transactions', async () => {
    // 1. Unused DRAFT channel deletes cleanly while audit logs remain immutable
    const draftChannel = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        code: `TEMP_DEL_${suffix.toUpperCase()}`,
        name: 'Temporary Unused Channel',
        channelTypeCode: 'DIRECT_SALES',
        defaultCurrencyId: currencyId,
        status: 'DRAFT',
      },
    })

    const delRes = await salesChannelService.deleteChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      channelId: draftChannel.id,
      reason: 'Created by mistake',
    })
    expect(delRes.deleted).toBe(true)

    const logsForDeleted = await salesChannelAuditService.queryLogs(companyId, {
      channelId: draftChannel.id,
    })
    expect(logsForDeleted.items.some((l) => l.action === 'CREATED')).toBe(true)

    // 2. Channel linked to a SalesOrder cannot be deactivated-and-deleted
    const usedChannel = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      data: {
        code: `HIST_${suffix.toUpperCase()}`,
        name: 'Historical Transaction Channel',
        channelTypeCode: 'DIRECT_SALES',
        defaultCurrencyId: currencyId,
        status: 'ACTIVE',
      },
    })

    await prisma.salesOrder.create({
      data: {
        companyId,
        branchId,
        customerId,
        orderNumber: `SO-HIST-${suffix}`,
        orderDate: new Date(),
        status: 'CONFIRMED',
        currencyId,
        subtotal: new Prisma.Decimal('100.0000'),
        grandTotal: new Prisma.Decimal('100.0000'),
        salesChannel: 'DIRECT_SALES',
        salesChannelId: usedChannel.id,
        createdByEmployeeId: requesterEmpId,
      },
    })

    const deactivated = await salesChannelService.deactivateChannel({
      companyId,
      actorEmployeeId: requesterEmpId,
      targetStatus: 'INACTIVE',
      data: { channelId: usedChannel.id, reason: 'Retiring legacy channel' },
    })
    expect(deactivated.channel.status).toBe('INACTIVE')

    await expect(
      salesChannelService.deleteChannel({
        companyId,
        actorEmployeeId: requesterEmpId,
        channelId: usedChannel.id,
      })
    ).rejects.toThrow(/CHANNEL_HAS_HISTORICAL_TRANSACTIONS/)

    // DB trigger directly rejects raw DELETE too
    await expect(
      prisma.salesChannel.delete({ where: { id: usedChannel.id } })
    ).rejects.toThrow(/CHANNEL_HAS_HISTORICAL_TRANSACTIONS/)
  })
})

/**
 * Unit Tests: Default Sales Channel Resolution Precedence & Multi-Role Conflict (T013)
 * Covers Scenario H (equal-priority multi-role conflict prompt) and User > Role Priority > Company fallback.
 */

import { describe, it, expect } from 'vitest'
import {
  SalesChannelResolutionError,
  SalesChannelResolutionService,
} from '@/modules/sales-channels/services/sales-channel-resolution.service'
import { createTestUuid } from './test-helpers'

function buildMockDb(opts: {
  channels?: Array<{ id: string; code: string; name: string; status: string }>
  employeeDefaultChannelId?: string | null
  companyDefaultChannelId?: string | null
  employeeChannels?: Array<{ salesChannelId: string; isDefault: boolean; isActive: boolean }>
  roleAssignments?: Array<{
    roleId: string
    roleName: string
    roleKey?: string
    channelPriority: number
    defaultSalesChannelId: string | null
    permissions?: string[]
  }>
  roleChannels?: Array<{ roleId: string; salesChannelId: string; isDefault: boolean }>
  posTerminal?: { id: string; salesChannelId: string | null; status: string } | null
}) {
  const chList = (opts.channels ?? []).map((c) => ({
    ...c,
    deactivatedAt: null,
    channelType: { code: c.code, promotionChannelMap: c.code },
  }))

  return {
    salesChannel: {
      findMany: async () => chList.filter((c) => c.status === 'ACTIVE'),
      findFirst: async ({ where }: any) =>
        chList.find((c) => c.id === where.id) ?? null,
    },
    employee: {
      findUnique: async () => ({
        id: 10n,
        status: 'ACTIVE',
        defaultSalesChannelId: opts.employeeDefaultChannelId ?? null,
      }),
    },
    company: {
      findUnique: async () => ({
        id: 1n,
        defaultSalesChannelId: opts.companyDefaultChannelId ?? null,
      }),
    },
    employeeRoleAssignment: {
      findMany: async () =>
        (opts.roleAssignments ?? []).map((ra) => ({
          role: {
            id: ra.roleId,
            key: ra.roleKey ?? 'sales_rep',
            name: ra.roleName,
            isActive: true,
            defaultSalesChannelId: ra.defaultSalesChannelId,
            channelPriority: ra.channelPriority,
            rolePermissions: (ra.permissions ?? []).map((k) => ({ permission: { key: k } })),
          },
        })),
    },
    employeeSalesChannel: {
      findMany: async () => opts.employeeChannels ?? [],
    },
    roleSalesChannel: {
      findMany: async () => opts.roleChannels ?? [],
    },
    posTerminal: {
      findUnique: async () => opts.posTerminal ?? null,
    },
  } as any
}

describe('US1: Default Sales Channel Resolution (T013)', () => {
  const service = new SalesChannelResolutionService()
  const chPos = createTestUuid()
  const chDirect = createTestUuid()
  const chB2b = createTestUuid()
  const chInactive = createTestUuid()

  const baseChannels = [
    { id: chPos, code: 'POS', name: 'POS Retail', status: 'ACTIVE' },
    { id: chDirect, code: 'DIRECT_SALES', name: 'Direct Sales', status: 'ACTIVE' },
    { id: chB2b, code: 'B2B_WHOLESALE', name: 'B2B Wholesale', status: 'ACTIVE' },
    { id: chInactive, code: 'OLD_CH', name: 'Inactive Channel', status: 'INACTIVE' },
  ]

  it('prefers explicit User Default over Role Default and Company Default', async () => {
    const db = buildMockDb({
      channels: baseChannels,
      employeeDefaultChannelId: chDirect,
      companyDefaultChannelId: chB2b,
      roleAssignments: [
        {
          roleId: createTestUuid(),
          roleName: 'Wholesale Rep',
          channelPriority: 50,
          defaultSalesChannelId: chB2b,
        },
      ],
    })

    const res = await service.resolveEffectiveChannel(
      { companyId: '1', employeeId: '10' },
      db
    )

    expect(res.status).toBe('RESOLVED_USER_DEFAULT')
    expect(res.resolvedChannelId).toBe(chDirect)
    expect(res.resolutionSource).toBe('USER')
  })

  it('resolves highest-priority Role Default when User Default is absent', async () => {
    const highRoleId = createTestUuid()
    const db = buildMockDb({
      channels: baseChannels,
      companyDefaultChannelId: chPos,
      roleAssignments: [
        {
          roleId: createTestUuid(),
          roleName: 'Direct Sales Rep',
          channelPriority: 10,
          defaultSalesChannelId: chDirect,
        },
        {
          roleId: highRoleId,
          roleName: 'B2B Key Account',
          channelPriority: 50,
          defaultSalesChannelId: chB2b,
        },
      ],
    })

    const res = await service.resolveEffectiveChannel(
      { companyId: '1', employeeId: '10' },
      db
    )

    expect(res.status).toBe('RESOLVED_ROLE_DEFAULT')
    expect(res.resolvedChannelId).toBe(chB2b)
    expect(res.winningRoleId).toBe(highRoleId)
    expect(res.winningRolePriority).toBe(50)
  })

  it('Scenario H: returns CONFLICT_REQUIRES_SELECTION when two roles have equal priority and different default channels', async () => {
    const db = buildMockDb({
      channels: baseChannels,
      companyDefaultChannelId: chPos,
      roleAssignments: [
        {
          roleId: createTestUuid(),
          roleName: 'Direct Rep',
          channelPriority: 10,
          defaultSalesChannelId: chDirect,
        },
        {
          roleId: createTestUuid(),
          roleName: 'Wholesale Rep',
          channelPriority: 10,
          defaultSalesChannelId: chB2b,
        },
      ],
    })

    const res = await service.resolveEffectiveChannel(
      { companyId: '1', employeeId: '10' },
      db
    )

    expect(res.status).toBe('CONFLICT_REQUIRES_SELECTION')
    expect(res.resolvedChannelId).toBeNull()
    expect(res.conflictingRoleDefaults).toHaveLength(2)
    expect(res.canSwitchChannel).toBe(true)
  })

  it('falls back to Company Default when inactive user/role channels are skipped', async () => {
    const db = buildMockDb({
      channels: baseChannels,
      employeeDefaultChannelId: chInactive,
      companyDefaultChannelId: chB2b,
      roleAssignments: [
        {
          roleId: createTestUuid(),
          roleName: 'Legacy Role',
          channelPriority: 5,
          defaultSalesChannelId: chInactive,
        },
      ],
    })

    const res = await service.resolveEffectiveChannel(
      { companyId: '1', employeeId: '10' },
      db
    )

    expect(res.status).toBe('RESOLVED_COMPANY_DEFAULT')
    expect(res.resolvedChannelId).toBe(chB2b)
    expect(res.resolutionSource).toBe('COMPANY')
  })

  it('rejects unauthorized channel access when employee is restricted to another channel', async () => {
    const db = buildMockDb({
      channels: baseChannels,
      employeeChannels: [{ salesChannelId: chDirect, isDefault: true, isActive: true }],
    })

    await expect(
      service.assertUserChannelAccess(db, {
        companyId: '1',
        employeeId: '10',
        salesChannelId: chB2b,
      })
    ).rejects.toThrow(SalesChannelResolutionError)
  })
})

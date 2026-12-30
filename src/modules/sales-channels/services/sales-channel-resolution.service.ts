/**
 * Deterministic Default Sales Channel Resolution & Channel Access Enforcement Service
 * Feature: 022-sales-pricing-channels (US1: T015)
 *
 * Resolution Precedence:
 *   0. POS Terminal Lock (when posTerminalId has an active salesChannelId)
 *   1. User Default (employee_sales_channels.is_default OR employees.default_sales_channel_id)
 *   2. Role Default across active in-window role assignments ordered by roles.channel_priority DESC
 *      - Equal highest priority with differing active channels => CONFLICT_REQUIRES_SELECTION
 *   3. Company Default (companies.default_sales_channel_id)
 *   4. MANUAL_SELECTION_REQUIRED
 */

import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  AllowedChannelSummaryDTO,
  ConflictingRoleDefaultDTO,
  EffectiveChannelResolutionDTO,
} from '@/modules/pricing/types/advanced-pricing.types'

export class SalesChannelResolutionError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'POS_CHANNEL_SWITCH_FORBIDDEN'
      | 'UNAUTHORIZED_SALES_CHANNEL'
      | 'CHANNEL_NOT_ACTIVE'
      | 'CHANNEL_NOT_FOUND'
      | 'CHANNEL_CONFLICT_SELECTION_REQUIRED'
  ) {
    super(message)
    this.name = 'SalesChannelResolutionError'
  }
}

interface ChannelRow {
  id: string
  code: string
  name: string
  status: string
  deactivatedAt?: Date | null
  channelType?: {
    code: string
    promotionChannelMap?: string | null
  } | null
}

function toAllowedSummary(ch: ChannelRow, isDefault: boolean): AllowedChannelSummaryDTO {
  return {
    id: ch.id,
    code: ch.code,
    name: ch.name,
    channelTypeCode: ch.channelType?.code ?? 'DIRECT_SALES',
    promotionChannelMap: ch.channelType?.promotionChannelMap ?? null,
    isDefault,
  }
}

function isActiveChannel(ch: ChannelRow | null | undefined): ch is ChannelRow {
  return Boolean(ch && ch.status === 'ACTIVE' && !ch.deactivatedAt)
}

export class SalesChannelResolutionService {
  /**
   * Deterministically resolves the effective default sales channel for an employee/terminal.
   */
  async resolveEffectiveChannel(
    params: {
      companyId: string | bigint
      employeeId: string | bigint
      posTerminalId?: string | null
      branchId?: string | bigint | null
      at?: Date
    },
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<EffectiveChannelResolutionDTO> {
    const companyIdBig = BigInt(String(params.companyId))
    const empIdBig = BigInt(String(params.employeeId))
    const now = params.at ?? new Date()

    const dbAny = db as any

    // Load active company channels
    const companyChannels: ChannelRow[] =
      typeof dbAny.salesChannel?.findMany === 'function'
        ? await dbAny.salesChannel.findMany({
            where: {
              companyId: companyIdBig,
              status: 'ACTIVE',
              deactivatedAt: null,
            },
            include: {
              channelType: { select: { code: true, promotionChannelMap: true } },
            },
            orderBy: [{ name: 'asc' }],
          })
        : []

    const activeChannelMap = new Map<string, ChannelRow>(
      companyChannels.map((c) => [c.id, c])
    )

    // Load employee + company + active role assignments + explicit channel grants
    const [employee, company, roleAssignments, empChannels] = await Promise.all([
      typeof dbAny.employee?.findUnique === 'function'
        ? dbAny.employee.findUnique({
            where: { id: empIdBig },
            select: {
              id: true,
              defaultSalesChannelId: true,
              status: true,
            },
          })
        : null,
      typeof dbAny.company?.findUnique === 'function'
        ? dbAny.company.findUnique({
            where: { id: companyIdBig },
            select: { id: true, defaultSalesChannelId: true },
          })
        : null,
      typeof dbAny.employeeRoleAssignment?.findMany === 'function'
        ? dbAny.employeeRoleAssignment.findMany({
            where: {
              employeeId: empIdBig,
              status: 'ACTIVE',
              effectiveFrom: { lte: now },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
            },
            include: {
              role: {
                select: {
                  id: true,
                  key: true,
                  name: true,
                  isActive: true,
                  defaultSalesChannelId: true,
                  channelPriority: true,
                  rolePermissions: {
                    select: { permission: { select: { key: true } } },
                  },
                },
              },
            },
          })
        : [],
      typeof dbAny.employeeSalesChannel?.findMany === 'function'
        ? dbAny.employeeSalesChannel.findMany({
            where: {
              companyId: companyIdBig,
              employeeId: empIdBig,
              isActive: true,
              validFrom: { lte: now },
              OR: [{ validTo: null }, { validTo: { gte: now } }],
            },
          })
        : [],
    ])

    const activeAssignments = (roleAssignments as any[]).filter((a) => a.role?.isActive)
    const activeRoleIds = activeAssignments.map((a) => String(a.role.id))

    const roleChannels: Array<{
      roleId: string
      salesChannelId: string
      isDefault: boolean
    }> =
      activeRoleIds.length > 0 && typeof dbAny.roleSalesChannel?.findMany === 'function'
        ? await dbAny.roleSalesChannel.findMany({
            where: {
              companyId: companyIdBig,
              roleId: { in: activeRoleIds },
              isActive: true,
            },
          })
        : []

    const permKeys = new Set<string>()
    let isSuperOrAdmin = false
    for (const a of activeAssignments) {
      if (a.role?.key === 'super_admin' || a.role?.key === 'system_owner') {
        isSuperOrAdmin = true
      }
      for (const rp of a.role?.rolePermissions ?? []) {
        if (rp.permission?.key) permKeys.add(rp.permission.key)
      }
    }

    const canSwitchPosChannel =
      isSuperOrAdmin ||
      permKeys.has('sales.channels.switch_pos') ||
      permKeys.has('pos.terminal.manage')

    // Compute permitted channel set
    const explicitEmpAllowedIds = new Set<string>(
      (empChannels as any[]).map((ec) => String(ec.salesChannelId))
    )
    const explicitRoleAllowedIds = new Set<string>(
      roleChannels.map((rc) => String(rc.salesChannelId))
    )

    // Also include explicit defaults in permitted set when explicit grants exist
    if (employee?.defaultSalesChannelId && explicitEmpAllowedIds.size > 0) {
      explicitEmpAllowedIds.add(String(employee.defaultSalesChannelId))
    }

    const hasExplicitChannelRestrictions =
      !isSuperOrAdmin && (explicitEmpAllowedIds.size > 0 || explicitRoleAllowedIds.size > 0)

    const permittedChannelIds = new Set<string>()
    if (!hasExplicitChannelRestrictions) {
      for (const ch of companyChannels) permittedChannelIds.add(ch.id)
    } else {
      for (const id of explicitEmpAllowedIds) {
        if (activeChannelMap.has(id)) permittedChannelIds.add(id)
      }
      for (const id of explicitRoleAllowedIds) {
        if (activeChannelMap.has(id)) permittedChannelIds.add(id)
      }
      for (const a of activeAssignments) {
        if (a.role?.defaultSalesChannelId && activeChannelMap.has(String(a.role.defaultSalesChannelId))) {
          permittedChannelIds.add(String(a.role.defaultSalesChannelId))
        }
      }
    }

    const isPermittedActive = (chId: string | null | undefined): chId is string =>
      Boolean(chId && activeChannelMap.has(chId) && (!hasExplicitChannelRestrictions || permittedChannelIds.has(chId)))

    const buildAllowedList = (defaultId: string | null): AllowedChannelSummaryDTO[] =>
      companyChannels
        .filter((c) => !hasExplicitChannelRestrictions || permittedChannelIds.has(c.id))
        .map((c) => toAllowedSummary(c, c.id === defaultId))

    // 0. POS Terminal Lock
    if (params.posTerminalId && typeof dbAny.posTerminal?.findUnique === 'function') {
      const terminal = await dbAny.posTerminal.findUnique({
        where: { id: params.posTerminalId },
        select: { id: true, salesChannelId: true, status: true },
      })
      if (terminal?.salesChannelId && activeChannelMap.has(terminal.salesChannelId)) {
        const ch = activeChannelMap.get(terminal.salesChannelId)!
        return {
          status: 'RESOLVED_POS_TERMINAL',
          resolvedChannelId: ch.id,
          resolvedChannelCode: ch.code,
          resolvedChannelName: ch.name,
          resolutionSource: 'POS_TERMINAL',
          allowedChannels: canSwitchPosChannel
            ? buildAllowedList(ch.id)
            : [toAllowedSummary(ch, true)],
          canSwitchChannel: canSwitchPosChannel,
          explanation: `Channel locked to POS terminal channel '${ch.code}'.`,
        }
      }
    }

    // 1. Explicit User Default
    const empDefaultRow = (empChannels as any[]).find((ec) => ec.isDefault && ec.isActive)
    const userDefaultChannelId =
      empDefaultRow?.salesChannelId ?? employee?.defaultSalesChannelId ?? null

    if (isPermittedActive(userDefaultChannelId)) {
      const ch = activeChannelMap.get(userDefaultChannelId)!
      return {
        status: 'RESOLVED_USER_DEFAULT',
        resolvedChannelId: ch.id,
        resolvedChannelCode: ch.code,
        resolvedChannelName: ch.name,
        resolutionSource: 'USER',
        allowedChannels: buildAllowedList(ch.id),
        canSwitchChannel: permittedChannelIds.size > 1 || !hasExplicitChannelRestrictions,
        explanation: `Resolved from explicit user default channel '${ch.code}'.`,
      }
    }

    // 2. Role Default by Priority DESC (with tie conflict detection)
    interface RoleDefaultCandidate {
      roleId: string
      roleName: string
      channelId: string
      channelCode: string
      channelName: string
      priority: number
    }

    const roleCandidates: RoleDefaultCandidate[] = []
    for (const a of activeAssignments) {
      const role = a.role
      if (!role) continue
      const roleChannelDefault = roleChannels.find(
        (rc) => String(rc.roleId) === String(role.id) && rc.isDefault
      )
      const chId = roleChannelDefault?.salesChannelId ?? role.defaultSalesChannelId ?? null
      if (!isPermittedActive(chId)) continue
      const ch = activeChannelMap.get(chId)!
      roleCandidates.push({
        roleId: String(role.id),
        roleName: role.name,
        channelId: ch.id,
        channelCode: ch.code,
        channelName: ch.name,
        priority: Number(role.channelPriority ?? 0),
      })
    }

    if (roleCandidates.length > 0) {
      roleCandidates.sort((a, b) => b.priority - a.priority)
      const highestPriority = roleCandidates[0].priority
      const topCandidates = roleCandidates.filter((c) => c.priority === highestPriority)
      const distinctChannelIds = new Set(topCandidates.map((c) => c.channelId))

      if (distinctChannelIds.size > 1) {
        const conflictingRoleDefaults: ConflictingRoleDefaultDTO[] = topCandidates.map((c) => ({
          roleId: c.roleId,
          roleName: c.roleName,
          channelId: c.channelId,
          channelCode: c.channelCode,
          channelName: c.channelName,
          priority: c.priority,
        }))

        return {
          status: 'CONFLICT_REQUIRES_SELECTION',
          resolvedChannelId: null,
          resolvedChannelCode: null,
          resolvedChannelName: null,
          resolutionSource: 'NONE',
          conflictingRoleDefaults,
          allowedChannels: buildAllowedList(null),
          canSwitchChannel: true,
          explanation:
            'Employee holds multiple active roles with equal priority pointing to different default sales channels. Manual channel selection is required.',
        }
      }

      const winner = topCandidates[0]
      return {
        status: 'RESOLVED_ROLE_DEFAULT',
        resolvedChannelId: winner.channelId,
        resolvedChannelCode: winner.channelCode,
        resolvedChannelName: winner.channelName,
        resolutionSource: 'ROLE',
        winningRoleId: winner.roleId,
        winningRoleName: winner.roleName,
        winningRolePriority: winner.priority,
        allowedChannels: buildAllowedList(winner.channelId),
        canSwitchChannel: permittedChannelIds.size > 1 || !hasExplicitChannelRestrictions,
        explanation: `Resolved from role '${winner.roleName}' (priority ${winner.priority}) default channel '${winner.channelCode}'.`,
      }
    }

    // 3. Company Default
    const companyDefaultId = company?.defaultSalesChannelId ?? null
    if (isPermittedActive(companyDefaultId)) {
      const ch = activeChannelMap.get(companyDefaultId)!
      return {
        status: 'RESOLVED_COMPANY_DEFAULT',
        resolvedChannelId: ch.id,
        resolvedChannelCode: ch.code,
        resolvedChannelName: ch.name,
        resolutionSource: 'COMPANY',
        allowedChannels: buildAllowedList(ch.id),
        canSwitchChannel: permittedChannelIds.size > 1 || !hasExplicitChannelRestrictions,
        explanation: `Resolved from company default sales channel '${ch.code}'.`,
      }
    }

    // 4. Manual Selection Required
    return {
      status: 'MANUAL_SELECTION_REQUIRED',
      resolvedChannelId: null,
      resolvedChannelCode: null,
      resolvedChannelName: null,
      resolutionSource: 'NONE',
      allowedChannels: buildAllowedList(null),
      canSwitchChannel: true,
      explanation: 'No active user, role, or company default sales channel is configured.',
    }
  }

  /**
   * Authoritatively verifies that an employee is allowed to transact on the target salesChannelId
   * and enforces POS terminal channel lock when posTerminalId is present.
   */
  async assertUserChannelAccess(
    db: Prisma.TransactionClient | typeof prisma,
    params: {
      companyId: string | bigint
      employeeId: string | bigint
      salesChannelId: string
      posTerminalId?: string | null
    }
  ): Promise<void> {
    const dbAny = db as any
    const companyIdBig = BigInt(String(params.companyId))
    const empIdBig = BigInt(String(params.employeeId))

    if (typeof dbAny.salesChannel?.findFirst === 'function') {
      const channel = await dbAny.salesChannel.findFirst({
        where: {
          id: params.salesChannelId,
          companyId: companyIdBig,
        },
        select: { id: true, code: true, status: true, deactivatedAt: true },
      })
      if (!channel) {
        throw new SalesChannelResolutionError(
          `CHANNEL_NOT_FOUND: Sales channel '${params.salesChannelId}' was not found.`,
          'CHANNEL_NOT_FOUND'
        )
      }
      if (!isActiveChannel(channel)) {
        throw new SalesChannelResolutionError(
          `CHANNEL_NOT_ACTIVE: Sales channel '${channel.code}' is not active.`,
          'CHANNEL_NOT_ACTIVE'
        )
      }
    }

    const resolution = await this.resolveEffectiveChannel(
      {
        companyId: companyIdBig,
        employeeId: empIdBig,
        posTerminalId: params.posTerminalId,
      },
      db
    )

    if (
      params.posTerminalId &&
      resolution.resolutionSource === 'POS_TERMINAL' &&
      resolution.resolvedChannelId &&
      resolution.resolvedChannelId !== params.salesChannelId &&
      !resolution.canSwitchChannel
    ) {
      throw new SalesChannelResolutionError(
        `POS_CHANNEL_SWITCH_FORBIDDEN: POS terminal is locked to sales channel '${resolution.resolvedChannelCode}'.`,
        'POS_CHANNEL_SWITCH_FORBIDDEN'
      )
    }

    if (
      resolution.allowedChannels.length > 0 &&
      !resolution.allowedChannels.some((c) => c.id === params.salesChannelId)
    ) {
      throw new SalesChannelResolutionError(
        `UNAUTHORIZED_SALES_CHANNEL: Employee #${empIdBig.toString()} is not authorized to transact on sales channel '${params.salesChannelId}'.`,
        'UNAUTHORIZED_SALES_CHANNEL'
      )
    }
  }

  async setCompanyDefaultChannel(
    companyId: string | bigint,
    salesChannelId: string | null
  ) {
    const companyIdBig = BigInt(String(companyId))
    if (salesChannelId) {
      const ch = await prisma.salesChannel.findFirst({
        where: { id: salesChannelId, companyId: companyIdBig, status: 'ACTIVE', deactivatedAt: null },
        select: { id: true },
      })
      if (!ch) {
        throw new SalesChannelResolutionError(
          'Company default channel must be an active sales channel in the same company.',
          'CHANNEL_NOT_ACTIVE'
        )
      }
    }

    return prisma.company.update({
      where: { id: companyIdBig },
      data: { defaultSalesChannelId: salesChannelId },
      select: { id: true, defaultSalesChannelId: true },
    })
  }

  async assignRoleChannels(params: {
    companyId: string | bigint
    roleId: string
    defaultSalesChannelId?: string | null
    channelPriority?: number
    allowedChannelIds?: string[]
    actorEmployeeId?: string | bigint | null
  }) {
    const companyIdBig = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    return prisma.$transaction(async (tx) => {
      if (
        params.defaultSalesChannelId !== undefined ||
        params.channelPriority !== undefined
      ) {
        await tx.role.update({
          where: { id: params.roleId },
          data: {
            ...(params.defaultSalesChannelId !== undefined
              ? { defaultSalesChannelId: params.defaultSalesChannelId }
              : {}),
            ...(params.channelPriority !== undefined
              ? { channelPriority: params.channelPriority }
              : {}),
          },
        })
      }

      if (params.allowedChannelIds !== undefined) {
        const uniqueAllowed = Array.from(
          new Set([
            ...params.allowedChannelIds,
            ...(params.defaultSalesChannelId ? [params.defaultSalesChannelId] : []),
          ])
        )

        await tx.roleSalesChannel.deleteMany({
          where: { companyId: companyIdBig, roleId: params.roleId },
        })

        if (uniqueAllowed.length > 0) {
          await tx.roleSalesChannel.createMany({
            data: uniqueAllowed.map((channelId) => ({
              companyId: companyIdBig,
              roleId: params.roleId,
              salesChannelId: channelId,
              isDefault: channelId === params.defaultSalesChannelId,
              isActive: true,
              createdByEmployeeId: actorId,
            })),
          })
        }
      }

      return tx.role.findUniqueOrThrow({
        where: { id: params.roleId },
        select: {
          id: true,
          key: true,
          name: true,
          defaultSalesChannelId: true,
          channelPriority: true,
        },
      })
    })
  }

  async assignEmployeeChannels(params: {
    companyId: string | bigint
    employeeId: string | bigint
    defaultSalesChannelId?: string | null
    allowedChannelIds?: string[]
    validFrom?: string
    validTo?: string | null
    actorEmployeeId?: string | bigint | null
  }) {
    const companyIdBig = BigInt(String(params.companyId))
    const empIdBig = BigInt(String(params.employeeId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    return prisma.$transaction(async (tx) => {
      if (params.defaultSalesChannelId !== undefined) {
        await tx.employee.update({
          where: { id: empIdBig },
          data: { defaultSalesChannelId: params.defaultSalesChannelId },
        })
      }

      if (params.allowedChannelIds !== undefined) {
        const uniqueAllowed = Array.from(
          new Set([
            ...params.allowedChannelIds,
            ...(params.defaultSalesChannelId ? [params.defaultSalesChannelId] : []),
          ])
        )

        await tx.employeeSalesChannel.deleteMany({
          where: { companyId: companyIdBig, employeeId: empIdBig },
        })

        if (uniqueAllowed.length > 0) {
          await tx.employeeSalesChannel.createMany({
            data: uniqueAllowed.map((channelId) => ({
              companyId: companyIdBig,
              employeeId: empIdBig,
              salesChannelId: channelId,
              isDefault: channelId === params.defaultSalesChannelId,
              isActive: true,
              validFrom: params.validFrom ? new Date(params.validFrom) : new Date(),
              validTo: params.validTo ? new Date(params.validTo) : null,
              createdByEmployeeId: actorId,
            })),
          })
        }
      }

      return this.resolveEffectiveChannel(
        { companyId: companyIdBig, employeeId: empIdBig },
        tx
      )
    })
  }

  async getUserEffectiveChannelPreview(
    companyId: string | bigint,
    employeeId: string | bigint
  ) {
    const companyIdBig = BigInt(String(companyId))
    const empIdBig = BigInt(String(employeeId))

    const [effective, employeeChannels, roleAssignments, allChannels] = await Promise.all([
      this.resolveEffectiveChannel({ companyId: companyIdBig, employeeId: empIdBig }),
      prisma.employeeSalesChannel.findMany({
        where: { companyId: companyIdBig, employeeId: empIdBig, isActive: true },
        select: { salesChannelId: true, isDefault: true, validFrom: true, validTo: true },
      }),
      prisma.employeeRoleAssignment.findMany({
        where: { employeeId: empIdBig, status: 'ACTIVE' },
        include: {
          role: {
            select: {
              id: true,
              key: true,
              name: true,
              defaultSalesChannelId: true,
              channelPriority: true,
              roleSalesChannels: {
                where: { companyId: companyIdBig, isActive: true },
                select: { salesChannelId: true, isDefault: true },
              },
            },
          },
        },
      }),
      prisma.salesChannel.findMany({
        where: { companyId: companyIdBig, status: 'ACTIVE', deactivatedAt: null },
        include: { channelType: { select: { code: true } } },
        orderBy: [{ name: 'asc' }],
      }),
    ])

    return {
      effective,
      employeeAllowedChannelIds: employeeChannels.map((c) => c.salesChannelId),
      employeeDefaultChannelId:
        employeeChannels.find((c) => c.isDefault)?.salesChannelId ?? null,
      inheritedRoles: roleAssignments.map((ra) => ({
        roleId: ra.role.id,
        roleKey: ra.role.key,
        roleName: ra.role.name,
        channelPriority: ra.role.channelPriority,
        defaultSalesChannelId:
          ra.role.roleSalesChannels.find((rc) => rc.isDefault)?.salesChannelId ??
          ra.role.defaultSalesChannelId,
        allowedChannelIds: ra.role.roleSalesChannels.map((rc) => rc.salesChannelId),
      })),
      availableChannels: allChannels.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        channelTypeCode: c.channelType.code,
      })),
    }
  }
}

export const salesChannelResolutionService = new SalesChannelResolutionService()

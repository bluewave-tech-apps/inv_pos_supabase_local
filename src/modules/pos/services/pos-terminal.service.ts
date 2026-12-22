/**
 * POS Terminal & Warehouse Assignment Service
 * Features: 010-transactions-management & 014-pos-management-module (US1: T020)
 */

import { randomUUID } from 'node:crypto'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import { CreatePosTerminalSchema, type CreatePosTerminalInput } from '../schemas/pos.schema'
import {
  CreatePosTerminalInputSchema,
  SetTerminalWarehousesSchema,
  TerminalStatusTransitionSchema,
  UpdatePosTerminalInputSchema,
} from '../schemas/pos-terminals.schema'
import type {
  PosAvailabilityPolicy,
  PosJsonObject,
  PosReturnWarehousePolicy,
  PosTerminalDto,
  PosTerminalPriceListSummaryDto,
  PosTerminalStatus,
  PosTerminalType,
  PosTerminalWarehouseDto,
  PosWarehousePolicy,
} from '../types/pos.types'
import { posAuditService } from './pos-audit.service'

/** Backward-compatible summary DTO used by existing POS flows/tests. */
export interface PosTerminalDTO {
  id: string
  companyId: string
  branchId: string
  branchName: string
  storeId: string
  storeName: string
  defaultWarehouseId: string
  defaultWarehouseName: string
  code: string
  name: string
  ipAddress: string | null
  isActive: boolean
  activeSessionId: string | null
  terminalType?: PosTerminalType
  allowCashSales?: boolean
  allowCardSales?: boolean
  allowReturns?: boolean
  allowDiscounts?: boolean
  allowOfflineSales?: boolean
  warehouseSelectionPolicy?: PosWarehousePolicy
  inventoryAvailabilityPolicy?: PosAvailabilityPolicy
  defaultPriceListId?: string | null
  defaultPriceList?: PosTerminalPriceListSummaryDto | null
  defaultCurrencyCode?: string | null
  defaultCurrencySymbol?: string | null
  salesChannelId?: string | null
  salesChannelCode?: string | null
  salesChannelName?: string | null
  salesChannelNameAr?: string | null
}

export interface ListTerminalsFilter {
  companyId: string | bigint
  branchId?: string | bigint
  storeId?: string
  status?: PosTerminalStatus
  terminalType?: PosTerminalType
  search?: string
  includeDeleted?: boolean
  page?: number
  pageSize?: number
  sortBy?: 'terminalCode' | 'name' | 'status' | 'createdAt' | 'updatedAt'
  sortDir?: 'asc' | 'desc'
}

export interface PaginatedTerminalsResult {
  items: PosTerminalDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

const VALID_TERMINAL_TRANSITIONS: Record<PosTerminalStatus, ReadonlySet<PosTerminalStatus>> = {
  DRAFT: new Set(['ACTIVE', 'INACTIVE', 'DECOMMISSIONED']),
  ACTIVE: new Set(['INACTIVE', 'MAINTENANCE', 'SUSPENDED', 'DECOMMISSIONED']),
  INACTIVE: new Set(['ACTIVE', 'MAINTENANCE', 'SUSPENDED', 'DECOMMISSIONED']),
  MAINTENANCE: new Set(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'DECOMMISSIONED']),
  SUSPENDED: new Set(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'DECOMMISSIONED']),
  DECOMMISSIONED: new Set(),
}

export class PosTerminalService {
  /**
   * Backward-compatible terminal creation API preserved for legacy/session tests.
   */
  async createTerminal(
    input: CreatePosTerminalInput,
    defaultCompanyId?: string,
    actorEmployeeId?: string | bigint | null
  ): Promise<PosTerminalDTO> {
    const validated = CreatePosTerminalSchema.parse(input)
    const companyIdStr = validated.companyId || defaultCompanyId
    if (!companyIdStr) {
      throw new Error('Company ID is required to create a POS terminal.')
    }

    const companyId = BigInt(companyIdStr)
    const branchId = BigInt(validated.branchId)
    const assignedWarehouseId = BigInt(validated.defaultWarehouseId)
    const normalizedCode = validated.code.toUpperCase()

    await this.assertWarehouseAllowedForStore(companyId, validated.storeId, branchId, assignedWarehouseId)

    let resolvedChannelId: string | null = (validated as any).salesChannelId ?? null
    let resolvedChannelCode = 'POS'
    if (resolvedChannelId) {
      const ch = await prisma.salesChannel.findFirst({ where: { id: resolvedChannelId, companyId } })
      if (!ch) throw new Error(`Sales channel ${resolvedChannelId} not found`)
      resolvedChannelCode = ch.code
    } else {
      const defaultChannel = await prisma.salesChannel.findFirst({ where: { companyId, code: 'POS', status: 'ACTIVE' } })
      if (defaultChannel) {
        resolvedChannelId = defaultChannel.id
        resolvedChannelCode = defaultChannel.code
      }
    }

    const terminal = await prisma.$transaction(async (tx) => {
      const created = await tx.posTerminal.create({
        data: {
          companyId,
          branchId,
          storeId: validated.storeId,
          assignedWarehouseId,
          terminalCode: normalizedCode,
          name: validated.name,
          salesChannel: resolvedChannelCode,
          salesChannelId: resolvedChannelId,
          ipAddress: validated.deviceIdentifier ?? null,
          isActive: validated.isActive,
          status: validated.isActive ? 'ACTIVE' : 'DRAFT',
          createdByEmployeeId: actorEmployeeId ? BigInt(String(actorEmployeeId)) : null,
          updatedByEmployeeId: actorEmployeeId ? BigInt(String(actorEmployeeId)) : null,
        },
        include: {
          branch: true,
          store: true,
          assignedWarehouse: true,
          sessions: { where: { status: 'OPEN' }, take: 1 },
        },
      })

      await tx.posTerminalWarehouse.create({
        data: {
          companyId,
          posTerminalId: created.id,
          warehouseId: assignedWarehouseId,
          isDefault: true,
          canSell: true,
          canReturn: true,
          priority: 1,
          isActive: true,
          assignedByEmployeeId: actorEmployeeId ? BigInt(String(actorEmployeeId)) : null,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId,
        eventType: 'POS_TERMINAL_CREATED',
        targetEntityType: 'POS_TERMINAL',
        targetEntityId: created.id,
        terminalId: created.id,
        newValues: {
          terminalCode: created.terminalCode,
          storeId: created.storeId,
          assignedWarehouseId: created.assignedWarehouseId.toString(),
          status: created.status,
        },
        domainEvent: {
          id: randomUUID(),
          eventType: 'pos.terminal.created',
          aggregateType: 'POS_TERMINAL',
          aggregateId: created.id,
          timestamp: created.createdAt.toISOString(),
          payload: {
            companyId: companyId.toString(),
            branchId: branchId.toString(),
            storeId: created.storeId,
            terminalId: created.id,
            code: created.terminalCode,
            status: created.status,
            actorEmployeeId: actorEmployeeId ? String(actorEmployeeId) : undefined,
          },
        },
      })

      return created
    })

    return this.mapTerminalDTO(terminal)
  }

  /**
   * Enterprise terminal creation supporting full policies, DRAFT/ACTIVE status,
   * initial warehouse allowlist entry, and audit/outbox emission.
   */
  async createTerminalV2(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
    initialStatus?: 'DRAFT' | 'ACTIVE'
  }): Promise<PosTerminalDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = CreatePosTerminalInputSchema.parse(params.data)
    const normalizedCode = validated.terminalCode.toUpperCase()
    const status = params.initialStatus ?? 'DRAFT'

    const store = await prisma.store.findFirst({
      where: { id: validated.storeId, branch: { companyId } },
      select: { id: true, branchId: true, isActive: true },
    })
    if (!store) {
      throw new Error(`Store #${validated.storeId} not found for company.`)
    }
    if (!store.isActive) {
      throw new Error(`Store #${validated.storeId} is inactive and cannot host new POS terminals.`)
    }

    const assignedWarehouseId = BigInt(validated.defaultWarehouseId)
    await this.assertWarehouseAllowedForStore(companyId, store.id, store.branchId, assignedWarehouseId)

    if (validated.defaultPriceListId) {
      await this.assertActiveEffectivePriceList(companyId, BigInt(validated.defaultPriceListId))
    }

    const duplicate = await prisma.posTerminal.findFirst({
      where: {
        storeId: store.id,
        terminalCode: normalizedCode,
        deletedAt: null,
      },
      select: { id: true },
    })
    if (duplicate) {
      throw new Error(`Conflict: terminal code '${normalizedCode}' already exists in store.`)
    }

    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    let resolvedChannelId: string | null = (validated as any).salesChannelId ?? null
    let resolvedChannelCode: string = validated.salesChannel ?? 'POS'
    if (resolvedChannelId) {
      const ch = await prisma.salesChannel.findFirst({ where: { id: resolvedChannelId, companyId } })
      if (!ch) throw new Error(`Sales channel ${resolvedChannelId} not found`)
      resolvedChannelCode = ch.code
    } else if (resolvedChannelCode) {
      const ch = await prisma.salesChannel.findFirst({ where: { companyId, code: resolvedChannelCode, status: 'ACTIVE' } })
      if (ch) {
        resolvedChannelId = ch.id
      }
    }

    const createdId = await prisma.$transaction(async (tx) => {
      const created = await tx.posTerminal.create({
        data: {
          companyId,
          branchId: store.branchId,
          storeId: store.id,
          assignedWarehouseId,
          terminalCode: normalizedCode,
          name: validated.name,
          terminalType: validated.terminalType,
          status,
          isActive: status === 'ACTIVE',
          salesChannel: resolvedChannelCode,
          salesChannelId: resolvedChannelId,
          warehouseSelectionPolicy: validated.warehouseSelectionPolicy,
          inventoryAvailabilityPolicy: validated.inventoryAvailabilityPolicy,
          returnWarehousePolicy: validated.returnWarehousePolicy,
          alternativeWarehousePolicy: validated.alternativeWarehousePolicy,
          defaultPriceListId: validated.defaultPriceListId ? BigInt(validated.defaultPriceListId) : null,
          defaultCurrencyId: validated.defaultCurrencyId ?? null,
          receiptTemplateId: validated.receiptTemplateId ? BigInt(validated.receiptTemplateId) : null,
          allowCashSales: validated.allowCashSales,
          allowCardSales: validated.allowCardSales,
          allowReturns: validated.allowReturns,
          allowDiscounts: validated.allowDiscounts,
          allowOfflineSales: validated.allowOfflineSales,
          receiptHeader: validated.receiptHeader ?? null,
          receiptFooter: validated.receiptFooter ?? null,
          ipAddress: validated.ipAddress ?? null,
          createdByEmployeeId: actorId,
          updatedByEmployeeId: actorId,
        },
      })

      await tx.posTerminalWarehouse.create({
        data: {
          companyId,
          posTerminalId: created.id,
          warehouseId: assignedWarehouseId,
          isDefault: true,
          canSell: true,
          canReturn: true,
          priority: 1,
          isActive: true,
          assignedByEmployeeId: actorId,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_TERMINAL_CREATED',
        targetEntityType: 'POS_TERMINAL',
        targetEntityId: created.id,
        terminalId: created.id,
        newValues: {
          terminalCode: created.terminalCode,
          name: created.name,
          storeId: created.storeId,
          branchId: created.branchId.toString(),
          terminalType: created.terminalType,
          status: created.status,
          assignedWarehouseId: created.assignedWarehouseId.toString(),
        },
        domainEvent: {
          id: randomUUID(),
          eventType: 'pos.terminal.created',
          aggregateType: 'POS_TERMINAL',
          aggregateId: created.id,
          timestamp: created.createdAt.toISOString(),
          payload: {
            companyId: companyId.toString(),
            branchId: store.branchId.toString(),
            storeId: created.storeId,
            terminalId: created.id,
            code: created.terminalCode,
            status: created.status,
            actorEmployeeId: actorId ? actorId.toString() : undefined,
          },
        },
      })

      return created.id
    })

    return this.getTerminalDetail(createdId, companyId)
  }

  /**
   * Backward-compatible list method preserved for existing callers.
   */
  async listTerminals(params: {
    companyId: string
    branchId?: string
    storeId?: string
    onlyActive?: boolean
  }): Promise<PosTerminalDTO[]> {
    const now = new Date()
    const terminals = await prisma.posTerminal.findMany({
      where: {
        companyId: BigInt(params.companyId),
        deletedAt: null,
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        ...(params.storeId ? { storeId: params.storeId } : {}),
        ...(params.onlyActive ? { isActive: true, status: 'ACTIVE' } : {}),
      },
      include: {
        branch: true,
        store: true,
        assignedWarehouse: true,
        defaultCurrency: { select: { id: true, code: true, symbol: true } },
        salesChannelRef: {
          select: { id: true, code: true, name: true, nameAr: true, status: true },
        },
        defaultPriceList: {
          include: {
            versions: {
              where: { status: 'PUBLISHED', effectiveFrom: { lte: now } },
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              take: 1,
              include: {
                currency: { select: { id: true, code: true, symbol: true } },
                _count: { select: { items: { where: { isActive: true } } } },
              },
            },
          },
        },
        sessions: { where: { status: 'OPEN' }, take: 1 },
      },
      orderBy: { terminalCode: 'asc' },
    })

    return terminals.map((t) => this.mapTerminalDTO(t))
  }

  /**
   * Paginated, filtered, and sorted Admin terminal directory query.
   */
  async listTerminalsV2(filter: ListTerminalsFilter): Promise<PaginatedTerminalsResult> {
    const companyId = BigInt(String(filter.companyId))
    const page = Math.max(1, filter.page ?? 1)
    const pageSize = Math.min(Math.max(1, filter.pageSize ?? 20), 100)
    const skip = (page - 1) * pageSize

    const where: Prisma.PosTerminalWhereInput = {
      companyId,
      ...(filter.includeDeleted ? {} : { deletedAt: null }),
      ...(filter.branchId ? { branchId: BigInt(String(filter.branchId)) } : {}),
      ...(filter.storeId ? { storeId: filter.storeId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.terminalType ? { terminalType: filter.terminalType } : {}),
    }

    if (filter.search?.trim()) {
      const q = filter.search.trim()
      where.OR = [
        { terminalCode: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { store: { name: { contains: q, mode: 'insensitive' } } },
      ]
    }

    const sortField = filter.sortBy ?? 'terminalCode'
    const sortDir = filter.sortDir ?? 'asc'
    const orderBy: Prisma.PosTerminalOrderByWithRelationInput = { [sortField]: sortDir }

    const [rows, total] = await Promise.all([
      prisma.posTerminal.findMany({
        where,
        include: {
          branch: { select: { name: true } },
          store: { select: { name: true } },
          assignedWarehouse: { select: { name: true } },
          warehouses: {
            where: { isActive: true },
            include: { warehouse: { select: { name: true, warehouseCode: true } } },
            orderBy: [{ isDefault: 'desc' }, { priority: 'asc' }],
          },
          registers: {
            where: { isActive: true },
            include: { cashRegister: { select: { registerCode: true, name: true } } },
          },
        },
        orderBy,
        take: pageSize,
        skip,
      }),
      prisma.posTerminal.count({ where }),
    ])

    return {
      items: rows.map((row) => this.mapTerminalDetailDto(row)),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    }
  }

  /**
   * Backward-compatible get by ID.
   */
  async getTerminalById(terminalId: string, companyId?: string): Promise<PosTerminalDTO> {
    const now = new Date()
    const terminal = await prisma.posTerminal.findFirst({
      where: {
        id: terminalId,
        deletedAt: null,
        ...(companyId ? { companyId: BigInt(companyId) } : {}),
      },
      include: {
        branch: true,
        store: true,
        assignedWarehouse: true,
        defaultCurrency: { select: { id: true, code: true, symbol: true } },
        salesChannelRef: {
          select: { id: true, code: true, name: true, nameAr: true, status: true },
        },
        defaultPriceList: {
          include: {
            versions: {
              where: { status: 'PUBLISHED', effectiveFrom: { lte: now } },
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              take: 1,
              include: {
                currency: { select: { id: true, code: true, symbol: true } },
                _count: { select: { items: { where: { isActive: true } } } },
              },
            },
          },
        },
        sessions: { where: { status: 'OPEN' }, take: 1 },
      },
    })

    if (!terminal) {
      throw new Error(`POS Terminal #${terminalId} not found.`)
    }

    return this.mapTerminalDTO(terminal)
  }

  /**
   * Full enterprise terminal detail including warehouses, employees, devices,
   * printers, payment methods, and paired cash registers.
   */
  async getTerminalDetail(
    terminalId: string,
    companyId?: string | bigint,
    includeDeleted = false
  ): Promise<PosTerminalDto> {
    const now = new Date()
    const row = await prisma.posTerminal.findFirst({
      where: {
        id: terminalId,
        ...(companyId !== undefined ? { companyId: BigInt(String(companyId)) } : {}),
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      include: {
        branch: { select: { name: true } },
        store: { select: { name: true } },
        assignedWarehouse: { select: { name: true } },
        defaultCurrency: { select: { id: true, code: true, symbol: true } },
        salesChannelRef: {
          select: { id: true, code: true, name: true, nameAr: true, status: true },
        },
        receiptTemplate: { select: { id: true, templateName: true, layoutFormat: true } },
        defaultPriceList: {
          include: {
            versions: {
              where: { status: 'PUBLISHED', effectiveFrom: { lte: now } },
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              take: 1,
              include: {
                currency: { select: { id: true, code: true, symbol: true } },
                _count: { select: { items: { where: { isActive: true } } } },
              },
            },
          },
        },
        warehouses: {
          include: { warehouse: { select: { name: true, warehouseCode: true } } },
          orderBy: [{ isDefault: 'desc' }, { priority: 'asc' }],
        },
        employees: {
          where: { isActive: true },
          include: {
            employee: {
              select: { firstName: true, lastName: true, employeeNumber: true },
            },
          },
          orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
        },
        devices: {
          orderBy: { createdAt: 'desc' },
        },
        printers: {
          orderBy: [{ isDefault: 'desc' }, { printerName: 'asc' }],
        },
        paymentMethods: {
          orderBy: { displayOrder: 'asc' },
        },
        registers: {
          where: { isActive: true },
          include: { cashRegister: { select: { registerCode: true, name: true } } },
        },
      },
    })

    if (!row) {
      throw new Error(`POS Terminal #${terminalId} not found.`)
    }

    return this.mapTerminalDetailDto(row)
  }

  /**
   * Updates terminal settings/metadata and keeps PosTerminalWarehouse default aligned
   * if defaultWarehouseId changes.
   */
  async updateTerminal(params: {
    companyId: string | bigint
    terminalId: string
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosTerminalDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = UpdatePosTerminalInputSchema.parse(params.data)

    const existing = await prisma.posTerminal.findFirst({
      where: { id: params.terminalId, companyId, deletedAt: null },
    })
    if (!existing) {
      throw new Error(`POS Terminal #${params.terminalId} not found.`)
    }
    if (existing.status === 'DECOMMISSIONED') {
      throw new Error('Decommissioned terminals cannot be edited.')
    }

    const nextCode = validated.terminalCode ? validated.terminalCode.toUpperCase() : undefined
    if (nextCode && nextCode !== existing.terminalCode) {
      const conflict = await prisma.posTerminal.findFirst({
        where: {
          storeId: existing.storeId,
          terminalCode: nextCode,
          deletedAt: null,
          NOT: { id: existing.id },
        },
        select: { id: true },
      })
      if (conflict) {
        throw new Error(`Conflict: terminal code '${nextCode}' already exists in store.`)
      }
    }

    const nextDefaultWhId = validated.defaultWarehouseId
      ? BigInt(validated.defaultWarehouseId)
      : existing.assignedWarehouseId

    if (nextDefaultWhId !== existing.assignedWarehouseId) {
      await this.assertWarehouseAllowedForStore(
        companyId,
        existing.storeId,
        existing.branchId,
        nextDefaultWhId
      )
    }

    if (validated.defaultPriceListId) {
      await this.assertActiveEffectivePriceList(companyId, BigInt(validated.defaultPriceListId))
    }

    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    let updatedChannelId: string | null | undefined = undefined
    let updatedChannelCode: string | undefined = validated.salesChannel
    if ((validated as any).salesChannelId !== undefined) {
      const chId = (validated as any).salesChannelId
      if (chId === null) {
        updatedChannelId = null
      } else {
        const ch = await prisma.salesChannel.findFirst({ where: { id: chId, companyId } })
        if (!ch) throw new Error(`Sales channel ${chId} not found`)
        updatedChannelId = ch.id
        updatedChannelCode = ch.code
      }
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.posTerminal.update({
        where: { id: existing.id },
        data: {
          ...(nextCode ? { terminalCode: nextCode } : {}),
          ...(validated.name !== undefined ? { name: validated.name } : {}),
          ...(validated.terminalType !== undefined ? { terminalType: validated.terminalType } : {}),
          ...(updatedChannelCode !== undefined ? { salesChannel: updatedChannelCode } : {}),
          ...(updatedChannelId !== undefined ? { salesChannelId: updatedChannelId } : {}),
          ...(validated.warehouseSelectionPolicy !== undefined
            ? { warehouseSelectionPolicy: validated.warehouseSelectionPolicy }
            : {}),
          ...(validated.inventoryAvailabilityPolicy !== undefined
            ? { inventoryAvailabilityPolicy: validated.inventoryAvailabilityPolicy }
            : {}),
          ...(validated.returnWarehousePolicy !== undefined
            ? { returnWarehousePolicy: validated.returnWarehousePolicy }
            : {}),
          ...(validated.alternativeWarehousePolicy !== undefined
            ? { alternativeWarehousePolicy: validated.alternativeWarehousePolicy }
            : {}),
          ...(validated.defaultPriceListId !== undefined
            ? {
                defaultPriceListId: validated.defaultPriceListId
                  ? BigInt(validated.defaultPriceListId)
                  : null,
              }
            : {}),
          ...(validated.defaultCurrencyId !== undefined
            ? { defaultCurrencyId: validated.defaultCurrencyId }
            : {}),
          ...(validated.receiptTemplateId !== undefined
            ? {
                receiptTemplateId: validated.receiptTemplateId
                  ? BigInt(validated.receiptTemplateId)
                  : null,
              }
            : {}),
          ...(validated.allowCashSales !== undefined
            ? { allowCashSales: validated.allowCashSales }
            : {}),
          ...(validated.allowCardSales !== undefined
            ? { allowCardSales: validated.allowCardSales }
            : {}),
          ...(validated.allowReturns !== undefined ? { allowReturns: validated.allowReturns } : {}),
          ...(validated.allowDiscounts !== undefined
            ? { allowDiscounts: validated.allowDiscounts }
            : {}),
          ...(validated.allowOfflineSales !== undefined
            ? { allowOfflineSales: validated.allowOfflineSales }
            : {}),
          ...(validated.receiptHeader !== undefined
            ? { receiptHeader: validated.receiptHeader }
            : {}),
          ...(validated.receiptFooter !== undefined
            ? { receiptFooter: validated.receiptFooter }
            : {}),
          ...(validated.ipAddress !== undefined ? { ipAddress: validated.ipAddress } : {}),
          assignedWarehouseId: nextDefaultWhId,
          updatedByEmployeeId: actorId,
        },
      })

      if (nextDefaultWhId !== existing.assignedWarehouseId) {
        await tx.posTerminalWarehouse.updateMany({
          where: { posTerminalId: existing.id, isDefault: true },
          data: { isDefault: false },
        })
        await tx.posTerminalWarehouse.upsert({
          where: {
            posTerminalId_warehouseId: {
              posTerminalId: existing.id,
              warehouseId: nextDefaultWhId,
            },
          },
          update: {
            isDefault: true,
            isActive: true,
            canSell: true,
          },
          create: {
            companyId,
            posTerminalId: existing.id,
            warehouseId: nextDefaultWhId,
            isDefault: true,
            canSell: true,
            canReturn: true,
            priority: 1,
            isActive: true,
            assignedByEmployeeId: actorId,
          },
        })
      }

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_TERMINAL_UPDATED',
        targetEntityType: 'POS_TERMINAL',
        targetEntityId: existing.id,
        terminalId: existing.id,
        oldValues: {
          terminalCode: existing.terminalCode,
          name: existing.name,
          assignedWarehouseId: existing.assignedWarehouseId.toString(),
          defaultPriceListId: existing.defaultPriceListId?.toString() ?? null,
          warehouseSelectionPolicy: existing.warehouseSelectionPolicy,
          inventoryAvailabilityPolicy: existing.inventoryAvailabilityPolicy,
        },
        newValues: {
          terminalCode: updated.terminalCode,
          name: updated.name,
          assignedWarehouseId: updated.assignedWarehouseId.toString(),
          defaultPriceListId: updated.defaultPriceListId?.toString() ?? null,
          warehouseSelectionPolicy: updated.warehouseSelectionPolicy,
          inventoryAvailabilityPolicy: updated.inventoryAvailabilityPolicy,
          changedFields: Object.keys(validated),
        },
      })
    })

    return this.getTerminalDetail(params.terminalId, companyId)
  }

  /**
   * Transitions terminal lifecycle state (DRAFT/ACTIVE/INACTIVE/MAINTENANCE/SUSPENDED/DECOMMISSIONED).
   */
  async transitionTerminalStatus(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosTerminalDto> {
    const companyId = BigInt(String(params.companyId))
    const validated = TerminalStatusTransitionSchema.parse(params.data)

    const existing = await prisma.posTerminal.findFirst({
      where: { id: validated.terminalId, companyId, deletedAt: null },
    })
    if (!existing) {
      throw new Error(`POS Terminal #${validated.terminalId} not found.`)
    }

    const fromStatus = existing.status as PosTerminalStatus
    const toStatus = validated.targetStatus as PosTerminalStatus
    if (fromStatus === toStatus) {
      return this.getTerminalDetail(existing.id, companyId)
    }

    if (!VALID_TERMINAL_TRANSITIONS[fromStatus]?.has(toStatus)) {
      throw new Error(
        `Invalid terminal status transition from ${fromStatus} to ${toStatus}.`
      )
    }

    if (toStatus === 'DECOMMISSIONED' || toStatus === 'SUSPENDED') {
      const openSessionCount = await prisma.posSession.count({
        where: { terminalId: existing.id, status: 'OPEN' },
      })
      if (openSessionCount > 0 && toStatus === 'DECOMMISSIONED') {
        throw new Error(
          'Cannot decommission terminal while an open POS session exists.'
        )
      }
    }

    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    await prisma.$transaction(async (tx) => {
      const updated = await tx.posTerminal.update({
        where: { id: existing.id },
        data: {
          status: toStatus,
          isActive: toStatus === 'ACTIVE',
          updatedByEmployeeId: actorId,
        },
      })

      const domainEvent =
        toStatus === 'ACTIVE'
          ? {
              id: randomUUID(),
              eventType: 'pos.terminal.activated' as const,
              aggregateType: 'POS_TERMINAL',
              aggregateId: existing.id,
              timestamp: updated.updatedAt.toISOString(),
              payload: {
                companyId: companyId.toString(),
                branchId: existing.branchId.toString(),
                storeId: existing.storeId,
                terminalId: existing.id,
                code: updated.terminalCode,
                status: toStatus,
                actorEmployeeId: actorId ? actorId.toString() : undefined,
              },
            }
          : toStatus === 'SUSPENDED'
            ? {
                id: randomUUID(),
                eventType: 'pos.terminal.suspended' as const,
                aggregateType: 'POS_TERMINAL',
                aggregateId: existing.id,
                timestamp: updated.updatedAt.toISOString(),
                payload: {
                  companyId: companyId.toString(),
                  branchId: existing.branchId.toString(),
                  storeId: existing.storeId,
                  terminalId: existing.id,
                  code: updated.terminalCode,
                  status: toStatus,
                  actorEmployeeId: actorId ? actorId.toString() : undefined,
                },
              }
            : undefined

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_TERMINAL_STATUS_CHANGED',
        targetEntityType: 'POS_TERMINAL',
        targetEntityId: existing.id,
        terminalId: existing.id,
        oldValues: { status: fromStatus, isActive: existing.isActive },
        newValues: { status: toStatus, isActive: toStatus === 'ACTIVE' },
        reason: validated.reason ?? null,
        domainEvent,
      })
    })

    return this.getTerminalDetail(existing.id, companyId)
  }

  /**
   * Soft-deletes an unused DRAFT terminal only. Operational/used terminals cannot be deleted.
   */
  async softDeleteDraftTerminal(params: {
    companyId: string | bigint
    terminalId: string
    actorEmployeeId?: string | bigint | null
    reason?: string | null
  }): Promise<{ deleted: true; terminalId: string }> {
    const companyId = BigInt(String(params.companyId))
    const existing = await prisma.posTerminal.findFirst({
      where: { id: params.terminalId, companyId, deletedAt: null },
    })
    if (!existing) {
      throw new Error(`POS Terminal #${params.terminalId} not found.`)
    }
    if (existing.status !== 'DRAFT') {
      throw new Error('Only DRAFT terminals with no operational history can be deleted.')
    }

    const [sessionCount, invoiceCount, shiftCount] = await Promise.all([
      prisma.posSession.count({ where: { terminalId: existing.id } }),
      prisma.salesInvoice.count({ where: { posTerminalId: existing.id } }),
      prisma.posEmployeeShift.count({ where: { posTerminalId: existing.id } }),
    ])

    if (sessionCount > 0 || invoiceCount > 0 || shiftCount > 0) {
      throw new Error(
        'Cannot delete terminal with operational history; decommission it instead.'
      )
    }

    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    await prisma.$transaction(async (tx) => {
      await tx.posTerminal.update({
        where: { id: existing.id },
        data: {
          deletedAt: new Date(),
          isActive: false,
          updatedByEmployeeId: actorId,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_TERMINAL_DELETED',
        targetEntityType: 'POS_TERMINAL',
        targetEntityId: existing.id,
        terminalId: existing.id,
        oldValues: { terminalCode: existing.terminalCode, status: existing.status },
        newValues: { deleted: true },
        reason: params.reason ?? 'Draft terminal removed',
      })
    })

    return { deleted: true, terminalId: existing.id }
  }

  /**
   * Replaces/updates the authorized warehouse allowlist and default warehouse for a terminal.
   */
  async setTerminalWarehouses(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint | null
    data: unknown
  }): Promise<PosTerminalWarehouseDto[]> {
    const companyId = BigInt(String(params.companyId))
    const validated = SetTerminalWarehousesSchema.parse(params.data)

    const terminal = await prisma.posTerminal.findFirst({
      where: { id: validated.terminalId, companyId, deletedAt: null },
      include: { warehouses: true },
    })
    if (!terminal) {
      throw new Error(`POS Terminal #${validated.terminalId} not found.`)
    }

    const activeDefaults = validated.warehouses.filter((w) => w.isDefault && w.isActive)
    if (activeDefaults.length !== 1) {
      throw new Error(
        'Terminal warehouse allowlist must specify exactly one active default warehouse.'
      )
    }

    const uniqueIds = new Set(validated.warehouses.map((w) => w.warehouseId))
    if (uniqueIds.size !== validated.warehouses.length) {
      throw new Error('Duplicate warehouse IDs are not permitted in terminal allowlist.')
    }

    for (const wh of validated.warehouses) {
      await this.assertWarehouseAllowedForStore(
        companyId,
        terminal.storeId,
        terminal.branchId,
        BigInt(wh.warehouseId)
      )
    }

    const defaultEntry = activeDefaults[0]
    const defaultWarehouseId = BigInt(defaultEntry.warehouseId)
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : null

    await prisma.$transaction(async (tx) => {
      // Clear active default flag first to satisfy partial unique index uq_pos_terminal_warehouses_default_active
      await tx.posTerminalWarehouse.updateMany({
        where: { posTerminalId: terminal.id },
        data: { isDefault: false, isActive: false },
      })

      for (const item of validated.warehouses) {
        const whId = BigInt(item.warehouseId)
        await tx.posTerminalWarehouse.upsert({
          where: {
            posTerminalId_warehouseId: {
              posTerminalId: terminal.id,
              warehouseId: whId,
            },
          },
          update: {
            isDefault: item.isDefault,
            canSell: item.canSell,
            canReturn: item.canReturn,
            priority: item.priority,
            isActive: item.isActive,
            assignedByEmployeeId: actorId,
          },
          create: {
            companyId,
            posTerminalId: terminal.id,
            warehouseId: whId,
            isDefault: item.isDefault,
            canSell: item.canSell,
            canReturn: item.canReturn,
            priority: item.priority,
            isActive: item.isActive,
            assignedByEmployeeId: actorId,
          },
        })
      }

      await tx.posTerminal.update({
        where: { id: terminal.id },
        data: {
          assignedWarehouseId: defaultWarehouseId,
          updatedByEmployeeId: actorId,
        },
      })

      await posAuditService.recordInTx(tx, {
        companyId,
        actorEmployeeId: actorId,
        eventType: 'POS_TERMINAL_WAREHOUSES_UPDATED',
        targetEntityType: 'POS_TERMINAL_WAREHOUSE',
        targetEntityId: terminal.id,
        terminalId: terminal.id,
        oldValues: {
          defaultWarehouseId: terminal.assignedWarehouseId.toString(),
          warehouseIds: terminal.warehouses
            .filter((w) => w.isActive)
            .map((w) => w.warehouseId.toString()),
        },
        newValues: {
          defaultWarehouseId: defaultWarehouseId.toString(),
          warehouses: validated.warehouses,
        },
      })
    })

    const detail = await this.getTerminalDetail(terminal.id, companyId)
    return detail.warehouses ?? []
  }

  /**
   * Lists authorized warehouses for a store/branch for admin configuration UIs.
   */
  async listTerminalAdminLookups(companyIdInput: string | bigint) {
    const companyId = BigInt(String(companyIdInput))
    const now = new Date()
    const [stores, warehouses, priceLists, currencies, templates, storeWarehouses, serviceBranches] =
      await Promise.all([
        prisma.store.findMany({
          where: { branch: { companyId }, isActive: true },
          include: { branch: { select: { id: true, name: true, branchCode: true } } },
          orderBy: { name: 'asc' },
        }),
        prisma.warehouse.findMany({
          where: { branch: { companyId }, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
          include: { branch: { select: { id: true, name: true } } },
          orderBy: { name: 'asc' },
        }),
        prisma.priceList.findMany({
          where: {
            companyId,
            status: 'ACTIVE',
            archivedAt: null,
            versions: {
              some: {
                status: 'PUBLISHED',
                effectiveFrom: { lte: now },
              },
            },
          },
          include: {
            versions: {
              where: { status: 'PUBLISHED', effectiveFrom: { lte: now } },
              orderBy: [{ effectiveFrom: 'desc' }, { versionNumber: 'desc' }],
              take: 1,
              include: {
                currency: { select: { id: true, code: true, symbol: true } },
                _count: { select: { items: { where: { isActive: true } } } },
              },
            },
          },
          orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
        }),
        prisma.currency.findMany({
          select: { id: true, code: true, name: true, symbol: true },
          orderBy: { code: 'asc' },
        }),
        prisma.invoiceTemplate.findMany({
          where: { companyId },
          select: { id: true, templateName: true, layoutFormat: true },
          orderBy: { templateName: 'asc' },
        }),
        prisma.storeWarehouse.findMany({
          where: { store: { branch: { companyId } }, isActive: true, approvalStatus: 'APPROVED' },
          select: { storeId: true, warehouseId: true, isDefaultSalesSource: true },
        }),
        prisma.warehouseServiceBranch.findMany({
          where: { branch: { companyId }, isActive: true, approvalStatus: 'APPROVED' },
          select: { branchId: true, warehouseId: true },
        }),
      ])

    return {
      stores: stores.map((s) => ({
        id: s.id,
        code: s.storeCode,
        name: s.name,
        branchId: s.branchId.toString(),
        branchName: s.branch?.name ?? '',
      })),
      warehouses: warehouses.map((w) => ({
        id: w.id.toString(),
        code: w.warehouseCode,
        name: w.name,
        branchId: w.branchId.toString(),
        branchName: w.branch?.name ?? '',
      })),
      storeWarehouses: storeWarehouses.map((sw) => ({
        storeId: sw.storeId,
        warehouseId: sw.warehouseId.toString(),
        isPrimary: sw.isDefaultSalesSource,
      })),
      serviceBranches: serviceBranches.map((sb) => ({
        branchId: sb.branchId.toString(),
        warehouseId: sb.warehouseId.toString(),
      })),
      priceLists: priceLists.map((pl) => this.buildPriceListSummary(pl)),
      currencies,
      receiptTemplates: templates.map((t) => ({
        id: t.id.toString(),
        name: t.templateName,
        type: t.layoutFormat,
      })),
    }
  }

  /**
   * Returns paginated audit timeline scoped to a terminal (terminal events, warehouse updates,
   * employee assignments, device bindings, etc.).
   */
  async getTerminalActivityHistory(
    companyId: string | bigint,
    terminalId: string,
    limit = 50,
    offset = 0
  ) {
    const companyIdStr = String(companyId)
    const take = Math.min(Math.max(limit, 1), 200)
    const skip = Math.max(offset, 0)

    const where: Prisma.SecurityAuditLogWhereInput = {
      targetEntityType: { startsWith: 'POS_' },
      AND: [
        { newValues: { path: ['companyId'], equals: companyIdStr } },
        {
          OR: [
            { targetEntityId: terminalId },
            { newValues: { path: ['terminalId'], equals: terminalId } },
          ],
        },
      ],
    }

    const [rows, total] = await Promise.all([
      prisma.securityAuditLog.findMany({
        where,
        include: {
          actorEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          targetEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      prisma.securityAuditLog.count({ where }),
    ])

    return {
      total,
      limit: take,
      offset: skip,
      logs: rows.map((r) => ({
        id: r.id.toString(),
        eventType: r.eventType,
        targetEntityType: r.targetEntityType,
        targetEntityId: r.targetEntityId,
        actorEmployeeId: r.actorEmployeeId?.toString() ?? null,
        actorName: r.actorEmployee
          ? `${r.actorEmployee.firstName} ${r.actorEmployee.lastName}`.trim()
          : null,
        targetEmployeeId: r.targetEmployeeId?.toString() ?? null,
        targetName: r.targetEmployee
          ? `${r.targetEmployee.firstName} ${r.targetEmployee.lastName}`.trim()
          : null,
        oldValues: r.oldValues as PosJsonObject | null,
        newValues: r.newValues as PosJsonObject | null,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
      })),
    }
  }

  /**
   * Validates warehouse belongs to store via APPROVED StoreWarehouse link, APPROVED
   * WarehouseServiceBranch link, or same-branch fallback when Store has no StoreWarehouse mappings.
   */
  async assertWarehouseAllowedForStore(
    companyId: bigint,
    storeId: string,
    branchId: bigint,
    warehouseId: bigint
  ): Promise<void> {
    const warehouse = await prisma.warehouse.findFirst({
      where: {
        id: warehouseId,
        branch: { companyId },
        ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
      },
      select: { id: true, branchId: true },
    })

    if (!warehouse) {
      throw new Error(
        `Warehouse #${warehouseId.toString()} does not exist or is inactive in company.`
      )
    }

    const [storeMappingCount, approvedStoreLink, approvedBranchService] = await Promise.all([
      prisma.storeWarehouse.count({ where: { storeId } }),
      prisma.storeWarehouse.findFirst({
        where: {
          storeId,
          warehouseId,
          isActive: true,
          approvalStatus: 'APPROVED',
        },
        select: { id: true },
      }),
      prisma.warehouseServiceBranch.findFirst({
        where: {
          branchId,
          warehouseId,
          isActive: true,
          approvalStatus: 'APPROVED',
        },
        select: { id: true },
      }),
    ])

    if (approvedStoreLink || approvedBranchService) {
      return
    }

    if (storeMappingCount === 0 && warehouse.branchId === branchId) {
      return
    }

    throw new Error(
      `Warehouse #${warehouseId.toString()} is not authorized for store #${storeId} (branch #${branchId.toString()}).`
    )
  }

  /**
   * Validates that a price list belongs to the company, is ACTIVE (not archived),
   * and has at least one PUBLISHED version effective now.
   */
  async assertActiveEffectivePriceList(companyId: bigint, priceListId: bigint): Promise<void> {
    if (typeof (prisma as any).priceList?.findFirst !== 'function') {
      return
    }
    const now = new Date()
    const valid = await prisma.priceList.findFirst({
      where: {
        id: priceListId,
        companyId,
        status: 'ACTIVE',
        archivedAt: null,
        versions: {
          some: {
            status: 'PUBLISHED',
            effectiveFrom: { lte: now },
          },
        },
      },
      select: { id: true },
    })

    if (!valid) {
      throw new Error(
        `Price list #${priceListId.toString()} is not active or has no effective published version.`
      )
    }
  }

  private buildPriceListSummary(pl: any): PosTerminalPriceListSummaryDto {
    const activeVersion = Array.isArray(pl?.versions) ? pl.versions[0] ?? null : null
    const isEffectiveActive =
      pl?.status === 'ACTIVE' && !pl?.archivedAt && Boolean(activeVersion)

    return {
      id: pl.id.toString(),
      code: pl.code,
      name: pl.name,
      type: pl.type ?? 'RETAIL',
      status: pl.status ?? 'ACTIVE',
      archivedAt: pl.archivedAt ? new Date(pl.archivedAt).toISOString() : null,
      isEffectiveActive,
      isDefault: Boolean(pl.isDefault),
      allowManualOverride: Boolean(pl.allowManualOverride),
      activeVersionId: activeVersion ? activeVersion.id.toString() : null,
      activeVersionNumber: activeVersion ? Number(activeVersion.versionNumber) : null,
      effectiveFrom: activeVersion?.effectiveFrom
        ? new Date(activeVersion.effectiveFrom).toISOString()
        : null,
      currencyId: activeVersion?.currency?.id ?? activeVersion?.currencyId ?? null,
      currencyCode: activeVersion?.currency?.code ?? null,
      currencySymbol: activeVersion?.currency?.symbol ?? null,
      taxInclusive: Boolean(activeVersion?.taxInclusive),
      pricedItemsCount: Number(activeVersion?._count?.items ?? 0),
    }
  }

  private mapTerminalDTO(terminal: any): PosTerminalDTO {
    const openSession = terminal.sessions?.[0] ?? null
    const defaultPriceList = terminal.defaultPriceList
      ? this.buildPriceListSummary(terminal.defaultPriceList)
      : null
    return {
      id: terminal.id,
      companyId: terminal.companyId.toString(),
      branchId: terminal.branchId.toString(),
      branchName: terminal.branch?.name ?? '',
      storeId: terminal.storeId,
      storeName: terminal.store?.name ?? '',
      defaultWarehouseId: terminal.assignedWarehouseId.toString(),
      defaultWarehouseName: terminal.assignedWarehouse?.name ?? '',
      code: terminal.terminalCode,
      name: terminal.name,
      ipAddress: terminal.ipAddress,
      isActive: terminal.isActive,
      activeSessionId: openSession ? openSession.id.toString() : null,
      terminalType: terminal.terminalType as PosTerminalType | undefined,
      allowCashSales: terminal.allowCashSales ?? true,
      allowCardSales: terminal.allowCardSales ?? true,
      allowReturns: terminal.allowReturns ?? true,
      allowDiscounts: terminal.allowDiscounts ?? true,
      allowOfflineSales: terminal.allowOfflineSales ?? false,
      warehouseSelectionPolicy: terminal.warehouseSelectionPolicy as PosWarehousePolicy | undefined,
      inventoryAvailabilityPolicy: terminal.inventoryAvailabilityPolicy as PosAvailabilityPolicy | undefined,
      defaultPriceListId: terminal.defaultPriceListId ? terminal.defaultPriceListId.toString() : null,
      defaultPriceList,
      defaultCurrencyCode: terminal.defaultCurrency?.code ?? null,
      defaultCurrencySymbol: terminal.defaultCurrency?.symbol ?? null,
      salesChannelId: terminal.salesChannelId ?? terminal.salesChannelRef?.id ?? null,
      salesChannelCode: terminal.salesChannelRef?.code ?? terminal.salesChannel ?? null,
      salesChannelName: terminal.salesChannelRef?.name ?? null,
      salesChannelNameAr: terminal.salesChannelRef?.nameAr ?? null,
    }
  }

  private mapTerminalDetailDto(row: any): PosTerminalDto {
    const defaultPriceListInfo = row.defaultPriceList
      ? this.buildPriceListSummary(row.defaultPriceList)
      : null
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      branchId: row.branchId.toString(),
      branchName: row.branch?.name ?? undefined,
      storeId: row.storeId,
      storeName: row.store?.name ?? undefined,
      assignedWarehouseId: row.assignedWarehouseId.toString(),
      assignedWarehouseName: row.assignedWarehouse?.name ?? undefined,
      terminalCode: row.terminalCode,
      name: row.name,
      terminalType: row.terminalType as PosTerminalType,
      status: row.status as PosTerminalStatus,
      salesChannel: row.salesChannel,
      salesChannelId: row.salesChannelId ?? null,
      defaultPriceListId: row.defaultPriceListId ? row.defaultPriceListId.toString() : null,
      defaultPriceListInfo,
      defaultCurrencyId: row.defaultCurrencyId ?? null,
      defaultCurrencyCode: row.defaultCurrency?.code ?? null,
      defaultCurrencySymbol: row.defaultCurrency?.symbol ?? null,
      receiptTemplateId: row.receiptTemplateId ? row.receiptTemplateId.toString() : null,
      receiptTemplateName: row.receiptTemplate?.templateName ?? null,
      receiptHeader: row.receiptHeader ?? null,
      receiptFooter: row.receiptFooter ?? null,
      ipAddress: row.ipAddress ?? null,
      allowCashSales: row.allowCashSales,
      allowCardSales: row.allowCardSales,
      allowReturns: row.allowReturns,
      allowDiscounts: row.allowDiscounts,
      allowOfflineSales: row.allowOfflineSales,
      warehouseSelectionPolicy: row.warehouseSelectionPolicy as PosWarehousePolicy,
      inventoryAvailabilityPolicy: row.inventoryAvailabilityPolicy as PosAvailabilityPolicy,
      returnWarehousePolicy: row.returnWarehousePolicy as PosReturnWarehousePolicy,
      alternativeWarehousePolicy: row.alternativeWarehousePolicy as PosWarehousePolicy,
      isActive: row.isActive,
      createdByEmployeeId: row.createdByEmployeeId ? row.createdByEmployeeId.toString() : null,
      updatedByEmployeeId: row.updatedByEmployeeId ? row.updatedByEmployeeId.toString() : null,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      warehouses: row.warehouses?.map((w: any) => ({
        id: w.id,
        companyId: w.companyId.toString(),
        posTerminalId: w.posTerminalId,
        warehouseId: w.warehouseId.toString(),
        warehouseName: w.warehouse?.name ?? undefined,
        warehouseCode: w.warehouse?.warehouseCode ?? null,
        isDefault: w.isDefault,
        canSell: w.canSell,
        canReturn: w.canReturn,
        priority: w.priority,
        isActive: w.isActive,
        assignedByEmployeeId: w.assignedByEmployeeId ? w.assignedByEmployeeId.toString() : null,
        createdAt: w.createdAt.toISOString(),
        updatedAt: w.updatedAt.toISOString(),
      })),
      employees: row.employees?.map((e: any) => ({
        id: e.id,
        companyId: e.companyId.toString(),
        posTerminalId: e.posTerminalId,
        employeeId: e.employeeId.toString(),
        employeeName: e.employee
          ? `${e.employee.firstName} ${e.employee.lastName}`.trim()
          : undefined,
        employeeCode: e.employee?.employeeNumber ?? null,
        assignedByEmployeeId: e.assignedByEmployeeId ? e.assignedByEmployeeId.toString() : null,
        assignedAt: e.assignedAt.toISOString(),
        validFrom: e.validFrom.toISOString(),
        validUntil: e.validUntil ? e.validUntil.toISOString() : null,
        isPrimary: e.isPrimary,
        isActive: e.isActive,
        revokedByEmployeeId: e.revokedByEmployeeId ? e.revokedByEmployeeId.toString() : null,
        revokedAt: e.revokedAt ? e.revokedAt.toISOString() : null,
        notes: e.notes ?? null,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString(),
      })),
      devices: row.devices?.map((d: any) => ({
        id: d.id,
        companyId: d.companyId.toString(),
        branchId: d.branchId.toString(),
        storeId: d.storeId,
        posTerminalId: d.posTerminalId,
        deviceCode: d.deviceCode,
        deviceName: d.deviceName,
        deviceType: d.deviceType,
        serialNumber: d.serialNumber,
        hardwareFingerprint: d.hardwareFingerprint,
        ipAddress: d.ipAddress,
        appVersion: d.appVersion,
        status: d.status,
        lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
        registeredByEmployeeId: d.registeredByEmployeeId
          ? d.registeredByEmployeeId.toString()
          : null,
        revokedByEmployeeId: d.revokedByEmployeeId ? d.revokedByEmployeeId.toString() : null,
        revokedAt: d.revokedAt ? d.revokedAt.toISOString() : null,
        revocationReason: d.revocationReason ?? null,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
      printers: row.printers?.map((p: any) => ({
        id: p.id,
        companyId: p.companyId.toString(),
        posTerminalId: p.posTerminalId,
        posDeviceId: p.posDeviceId ?? null,
        printerName: p.printerName,
        connectionType: p.connectionType,
        ipAddress: p.ipAddress ?? null,
        port: p.port ?? null,
        paperSize: p.paperSize,
        isDefault: p.isDefault,
        autoPrintReceipt: p.autoPrintReceipt,
        isActive: p.isActive,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
      paymentMethods: row.paymentMethods?.map((pm: any) => ({
        id: pm.id,
        companyId: pm.companyId.toString(),
        posTerminalId: pm.posTerminalId,
        paymentMethod: pm.paymentMethod,
        isEnabled: pm.isEnabled,
        requiresReference: pm.requiresReference,
        allowRefund: pm.allowRefund,
        minAmount: pm.minAmount ? Number(pm.minAmount) : null,
        maxAmount: pm.maxAmount ? Number(pm.maxAmount) : null,
        gatewayProvider: pm.gatewayProvider ?? null,
        gatewayConfig: (pm.gatewayConfig as PosJsonObject | null) ?? null,
        displayOrder: pm.displayOrder,
        updatedByEmployeeId: pm.updatedByEmployeeId ? pm.updatedByEmployeeId.toString() : null,
        createdAt: pm.createdAt.toISOString(),
        updatedAt: pm.updatedAt.toISOString(),
      })),
      registers: row.registers?.map((r: any) => ({
        id: r.id,
        companyId: r.companyId.toString(),
        posTerminalId: r.posTerminalId,
        cashRegisterId: r.cashRegisterId,
        registerCode: r.cashRegister?.registerCode ?? undefined,
        registerName: r.cashRegister?.name ?? undefined,
        isDefault: r.isDefault,
        isActive: r.isActive,
        assignedByEmployeeId: r.assignedByEmployeeId ? r.assignedByEmployeeId.toString() : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const posTerminalService = new PosTerminalService()

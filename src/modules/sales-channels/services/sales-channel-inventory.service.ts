/**
 * Sales Channel Inventory Policy, Soft Allocations & Live Sellable Availability Service (T035 / US3)
 * Reads central InventoryItem & StockBalance without touching or duplicating central stock ledger,
 * enforces allowNegativeStock = false unconditionally, and honors ALLOCATION_OVERRIDE ApprovalPolicy.
 * Feature: 015-sales-channels-management
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters'
import { toDecimal } from '@/lib/math/decimal'
import {
  ChannelAvailabilityQueryContractSchema,
  UpdateChannelInventoryPolicyContractSchema,
  UpsertChannelAllocationContractSchema,
} from '../schemas/sales-channels-fulfillment.schema'
import type {
  ChannelAvailabilityItemDto,
  SalesChannelApprovalRequestDto,
  SalesChannelInventoryAllocationDto,
  SalesChannelInventoryPolicyDto,
  SalesChannelInventoryPolicyType,
} from '../types/sales-channels.types'
import {
  computeCentralAvailable,
  computeChannelVariantAvailability,
} from '../utils/inventory-policy-math'
import { salesChannelApprovalService } from './sales-channel-approval.service'
import { salesChannelAuditService } from './sales-channel-audit.service'
import { salesChannelAuthService } from './sales-channel-auth.service'

export class SalesChannelInventoryError extends Error {
  constructor(
    message: string,
    public readonly code: string
  ) {
    super(message)
    this.name = 'SalesChannelInventoryError'
  }
}

export interface UpsertAllocationResult {
  status: 'APPLIED' | 'PENDING_APPROVAL'
  allocation: SalesChannelInventoryAllocationDto | null
  approvalRequest: SalesChannelApprovalRequestDto | null
}

const ALLOCATION_INCLUDE = {
  warehouse: { select: { warehouseCode: true, name: true } },
  productVariant: { select: { sku: true, variantName: true } },
}

export class SalesChannelInventoryService {
  /**
   * Reads 1:1 channel inventory policy (initializing strict allowNegativeStock=false default if missing).
   */
  async getPolicy(
    companyId: string | bigint,
    channelId: string
  ): Promise<SalesChannelInventoryPolicyDto> {
    const cid = BigInt(String(companyId))
    const row = await prisma.salesChannelInventoryPolicy.findFirst({
      where: { companyId: cid, salesChannelId: channelId },
    })
    if (!row) {
      const channel = await prisma.salesChannel.findFirst({
        where: { id: channelId, companyId: cid },
        select: { id: true },
      })
      if (!channel) {
        throw new SalesChannelInventoryError(`Sales channel ${channelId} not found.`, 'NOT_FOUND')
      }
      const created = await prisma.salesChannelInventoryPolicy.create({
        data: {
          companyId: cid,
          salesChannelId: channelId,
          inventoryPolicy: 'SHARED',
          safetyStock: new Prisma.Decimal(0),
          bufferQuantity: new Prisma.Decimal(0),
          allowNegativeStock: false,
        },
      })
      return this.mapPolicyDto(created)
    }
    return this.mapPolicyDto(row)
  }

  /**
   * Updates channel inventory pooling policy while strictly blocking allowNegativeStock = true.
   */
  async updatePolicy(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    data: unknown
  }): Promise<SalesChannelInventoryPolicyDto> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))

    if (
      params.data &&
      typeof params.data === 'object' &&
      'allowNegativeStock' in params.data &&
      (params.data as { allowNegativeStock?: unknown }).allowNegativeStock === true
    ) {
      throw new SalesChannelInventoryError(
        'ALLOW_NEGATIVE_STOCK_FORBIDDEN: allowNegativeStock cannot be enabled on any sales channel.',
        'ALLOW_NEGATIVE_STOCK_FORBIDDEN'
      )
    }

    const validated = UpdateChannelInventoryPolicyContractSchema.parse(params.data)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.inventory.manage',
        salesChannelId: validated.channelId,
      })
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.salesChannelInventoryPolicy.findFirst({
        where: { companyId, salesChannelId: validated.channelId },
      })

      const row = await tx.salesChannelInventoryPolicy.upsert({
        where: { salesChannelId: validated.channelId },
        update: {
          inventoryPolicy: validated.inventoryPolicy,
          safetyStock: new Prisma.Decimal(validated.safetyStock),
          bufferQuantity: new Prisma.Decimal(validated.bufferQuantity),
          maxSellableQuantity:
            validated.maxSellableQuantity !== null &&
            validated.maxSellableQuantity !== undefined
              ? new Prisma.Decimal(validated.maxSellableQuantity)
              : null,
          allowNegativeStock: false,
          updatedByEmployeeId: actorEmployeeId,
        },
        create: {
          companyId,
          salesChannelId: validated.channelId,
          inventoryPolicy: validated.inventoryPolicy,
          safetyStock: new Prisma.Decimal(validated.safetyStock),
          bufferQuantity: new Prisma.Decimal(validated.bufferQuantity),
          maxSellableQuantity:
            validated.maxSellableQuantity !== null &&
            validated.maxSellableQuantity !== undefined
              ? new Prisma.Decimal(validated.maxSellableQuantity)
              : null,
          allowNegativeStock: false,
          updatedByEmployeeId: actorEmployeeId,
        },
      })

      await salesChannelAuditService.recordInTx(tx, {
        companyId,
        salesChannelId: validated.channelId,
        actorEmployeeId,
        actorAuthId: params.authUserId ?? null,
        entityType: 'SALES_CHANNEL_INVENTORY_POLICY',
        entityId: row.id,
        action: 'UPDATED',
        previousValues: existing
          ? {
              inventoryPolicy: existing.inventoryPolicy,
              safetyStock: existing.safetyStock.toString(),
              bufferQuantity: existing.bufferQuantity.toString(),
              maxSellableQuantity: existing.maxSellableQuantity?.toString() ?? null,
              allowNegativeStock: false,
            }
          : null,
        newValues: {
          inventoryPolicy: row.inventoryPolicy,
          safetyStock: row.safetyStock.toString(),
          bufferQuantity: row.bufferQuantity.toString(),
          maxSellableQuantity: row.maxSellableQuantity?.toString() ?? null,
          allowNegativeStock: false,
        },
      })

      return row
    })

    return this.mapPolicyDto(updated)
  }

  /**
   * Lists soft-allocations for a channel (optionally restricted to allowed warehouseIds).
   */
  async listAllocations(
    companyId: string | bigint,
    channelId: string,
    allowedWarehouseIds?: bigint[] | null
  ): Promise<SalesChannelInventoryAllocationDto[]> {
    const cid = BigInt(String(companyId))
    const rows = await prisma.salesChannelInventoryAllocation.findMany({
      where: {
        companyId: cid,
        salesChannelId: channelId,
        ...(allowedWarehouseIds ? { warehouseId: { in: allowedWarehouseIds } } : {}),
      },
      include: ALLOCATION_INCLUDE,
      orderBy: [{ priority: 'asc' }, { warehouseId: 'asc' }],
    })
    return rows.map((r) => this.mapAllocationDto(r))
  }

  /**
   * Upserts a soft-allocation row capped against central Available = On Hand - Reserved,
   * or queues ALLOCATION_OVERRIDE for dual control when an active ApprovalPolicy matches.
   */
  async upsertAllocation(params: {
    companyId: string | bigint
    actorEmployeeId: string | bigint
    authUserId?: string | null
    enforceRbac?: boolean
    bypassApprovalPolicy?: boolean
    data: unknown
  }): Promise<UpsertAllocationResult> {
    const companyId = BigInt(String(params.companyId))
    const actorEmployeeId = BigInt(String(params.actorEmployeeId))
    const validated = UpsertChannelAllocationContractSchema.parse(params.data)
    const warehouseId = BigInt(validated.warehouseId)
    const productVariantId = BigInt(validated.productVariantId)

    if (params.enforceRbac !== false) {
      await salesChannelAuthService.assertAccess({
        companyId,
        employeeId: actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: 'sales_channels.inventory.allocations.manage',
        salesChannelId: validated.channelId,
        warehouseId,
      })
    }

    const [channel, warehouse, variant] = await Promise.all([
      prisma.salesChannel.findFirst({
        where: { id: validated.channelId, companyId },
        select: { id: true, code: true },
      }),
      prisma.warehouse.findFirst({
        where: { id: warehouseId, branch: { companyId }, ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE },
        select: { id: true, warehouseCode: true },
      }),
      prisma.productVariant.findFirst({
        where: { id: productVariantId, companyId, deletedAt: null },
        select: { id: true, sku: true },
      }),
    ])

    if (!channel) {
      throw new SalesChannelInventoryError(
        `Sales channel ${validated.channelId} not found.`,
        'NOT_FOUND'
      )
    }
    if (!warehouse) {
      throw new SalesChannelInventoryError(
        `Warehouse ${validated.warehouseId} not found in company.`,
        'NOT_FOUND'
      )
    }
    if (!variant) {
      throw new SalesChannelInventoryError(
        `Product variant ${validated.productVariantId} not found.`,
        'NOT_FOUND'
      )
    }

    // Check real-time central Available = sum(max(0, OnHand - Reserved)) at this warehouse
    const balances = await prisma.stockBalance.findMany({
      where: {
        companyId,
        warehouseId,
        stockStatus: 'AVAILABLE',
        inventoryItem: { productVariantId, companyId, isArchived: false },
      },
      select: { quantityOnHand: true, quantityReserved: true },
    })

    let centralAvailable = new Decimal(0)
    for (const b of balances) {
      centralAvailable = centralAvailable.plus(
        computeCentralAvailable(b.quantityOnHand.toString(), b.quantityReserved.toString())
      )
    }

    const requestedQty = toDecimal(validated.allocatedQuantity)
    if (requestedQty.gt(centralAvailable) && !params.bypassApprovalPolicy) {
      const overridePolicy = await salesChannelApprovalService.findMatchingPolicy({
        operationType: 'ALLOCATION_OVERRIDE',
        warehouseId: warehouse.id.toString(),
        quantity: requestedQty.toNumber(),
      })

      if (overridePolicy) {
        const approvalRequest =
          await salesChannelApprovalService.createPendingApprovalRequest({
            companyId,
            requestedByEmployeeId: actorEmployeeId,
            authUserId: params.authUserId,
            approvalPolicyId: overridePolicy.id,
            enforceRbac: false,
            data: {
              channelId: channel.id,
              operationType: 'ALLOCATION_OVERRIDE',
              referenceEntityType: 'SALES_CHANNEL_ALLOCATION',
              referenceEntityId: `${warehouse.id.toString()}:${variant.id.toString()}`,
              warehouseId: warehouse.id.toString(),
              requestedPayload: {
                warehouseId: warehouse.id.toString(),
                productVariantId: variant.id.toString(),
                allocatedQuantity: validated.allocatedQuantity,
                priority: validated.priority,
                isActive: validated.isActive,
                centralAvailable: centralAvailable.toString(),
              },
              reason: `Allocation override requested (${validated.allocatedQuantity} > available ${centralAvailable.toString()}) for ${variant.sku} @ ${warehouse.warehouseCode}`,
            },
          })

        return {
          status: 'PENDING_APPROVAL',
          allocation: null,
          approvalRequest,
        }
      }

      throw new SalesChannelInventoryError(
        `ALLOCATION_EXCEEDS_AVAILABLE: Requested allocation (${validated.allocatedQuantity}) exceeds central available stock (${centralAvailable.toString()}) at warehouse ${warehouse.warehouseCode}.`,
        'ALLOCATION_EXCEEDS_AVAILABLE'
      )
    }

    const saved = await prisma.$transaction(async (tx) => {
      return this.applyAllocationInTx(tx, {
        companyId,
        channelId: channel.id,
        warehouseId,
        productVariantId,
        allocatedQuantity: validated.allocatedQuantity,
        priority: validated.priority,
        isActive: validated.isActive,
        actorEmployeeId,
        authUserId: params.authUserId ?? null,
      })
    })

    return {
      status: 'APPLIED',
      allocation: saved,
      approvalRequest: null,
    }
  }

  /**
   * Computes non-negative sellable availability for 1..200 variants across prioritized channel warehouses
   * with optional UOM scaling (stock UOM -> requested checkout/catalog UOM) without touching StockBalance.
   */
  async computeAvailability(
    companyId: string | bigint,
    rawQuery: unknown
  ): Promise<ChannelAvailabilityItemDto[]> {
    const cid = BigInt(String(companyId))
    const query = ChannelAvailabilityQueryContractSchema.parse(rawQuery)
    const variantIds = Array.from(new Set(query.productVariantIds.map((id) => BigInt(id))))
    const warehouseFilterId = query.warehouseId ? BigInt(query.warehouseId) : null
    const targetUomId = query.uomId ? BigInt(query.uomId) : null

    const [policy, locations, inventoryItems, allocations, targetUom, variants] =
      await Promise.all([
        this.getPolicy(cid, query.channelId),
        prisma.salesChannelFulfillmentLocation.findMany({
          where: {
            companyId: cid,
            salesChannelId: query.channelId,
            isActive: true,
            ...(warehouseFilterId ? { warehouseId: warehouseFilterId } : {}),
          },
          include: {
            warehouse: { select: { id: true, warehouseCode: true } },
          },
          orderBy: [{ priority: 'asc' }, { isDefault: 'desc' }],
        }),
        prisma.inventoryItem.findMany({
          where: {
            companyId: cid,
            productVariantId: { in: variantIds },
            status: 'ACTIVE',
            isArchived: false,
          },
          select: {
            id: true,
            productVariantId: true,
            stockUomId: true,
            stockUom: { select: { id: true, categoryId: true, factorToBase: true } },
          },
        }),
        prisma.salesChannelInventoryAllocation.findMany({
          where: {
            companyId: cid,
            salesChannelId: query.channelId,
            isActive: true,
            productVariantId: { in: variantIds },
            ...(warehouseFilterId ? { warehouseId: warehouseFilterId } : {}),
          },
        }),
        targetUomId
          ? prisma.unitOfMeasure.findUnique({
              where: { id: targetUomId },
              select: { id: true, categoryId: true, factorToBase: true },
            })
          : Promise.resolve(null),
        prisma.productVariant.findMany({
          where: { id: { in: variantIds }, companyId: cid },
          select: { id: true, productId: true },
        }),
      ])

    const warehouseIds = locations.map((l) => l.warehouseId)
    const itemIds = inventoryItems.map((i) => i.id)

    const [balances, unitConversions] = await Promise.all([
      itemIds.length > 0 && warehouseIds.length > 0
        ? prisma.stockBalance.findMany({
            where: {
              companyId: cid,
              inventoryItemId: { in: itemIds },
              warehouseId: { in: warehouseIds },
              stockStatus: 'AVAILABLE',
            },
            select: {
              inventoryItemId: true,
              warehouseId: true,
              quantityOnHand: true,
              quantityReserved: true,
            },
          })
        : Promise.resolve([]),
      targetUomId && variants.length > 0
        ? prisma.productUnitConversion.findMany({
            where: {
              companyId: cid,
              isActive: true,
              productId: { in: variants.map((v) => v.productId) },
            },
          })
        : Promise.resolve([]),
    ])

    const itemByVariant = new Map(
      inventoryItems.map((item) => [item.productVariantId.toString(), item])
    )
    const variantProductMap = new Map(variants.map((v) => [v.id.toString(), v.productId]))
    const allocationMap = new Map(
      allocations.map((a) => [`${a.productVariantId.toString()}:${a.warehouseId.toString()}`, a])
    )

    // Sum balances per (inventoryItemId, warehouseId) across batches/locations
    const balanceSumMap = new Map<string, { onHand: Decimal; reserved: Decimal }>()
    for (const b of balances) {
      const key = `${b.inventoryItemId.toString()}:${b.warehouseId.toString()}`
      const cur = balanceSumMap.get(key) ?? {
        onHand: new Decimal(0),
        reserved: new Decimal(0),
      }
      cur.onHand = cur.onHand.plus(b.quantityOnHand.toString())
      cur.reserved = cur.reserved.plus(b.quantityReserved.toString())
      balanceSumMap.set(key, cur)
    }

    return query.productVariantIds.map((vid) => {
      const invItem = itemByVariant.get(vid)
      if (!invItem) {
        return computeChannelVariantAvailability({
          productVariantId: vid,
          inventoryTracked: false,
          policyType: policy.inventoryPolicy,
          safetyStock: policy.safetyStock,
          bufferQuantity: policy.bufferQuantity,
          maxSellableQuantity: policy.maxSellableQuantity,
          allowNegativeStock: false,
          warehouses: locations.map((loc) => ({
            warehouseId: loc.warehouseId.toString(),
            warehouseCode: loc.warehouse.warehouseCode,
            priority: loc.priority,
            onHand: '0',
            reserved: '0',
            allocatedQuantity:
              allocationMap.get(`${vid}:${loc.warehouseId.toString()}`)
                ?.allocatedQuantity.toString() ?? null,
          })),
        })
      }

      // Resolve UOM conversion ratio between invItem.stockUom -> targetUom if provided
      let sourceFactorToBase = invItem.stockUom.factorToBase.toString()
      let targetFactorToBase = sourceFactorToBase
      if (targetUom) {
        if (targetUom.categoryId === invItem.stockUom.categoryId) {
          targetFactorToBase = targetUom.factorToBase.toString()
        } else {
          const pid = variantProductMap.get(vid)
          const conv = unitConversions.find(
            (c) =>
              c.productId === pid &&
              (c.variantId === null || c.variantId.toString() === vid) &&
              ((c.fromUomId === invItem.stockUomId && c.toUomId === targetUom.id) ||
                (c.toUomId === invItem.stockUomId && c.fromUomId === targetUom.id))
          )
          if (conv) {
            if (conv.fromUomId === invItem.stockUomId) {
              // stockQty * conversionFactor = targetQty => targetFactor = 1 / convFactor when source = 1
              sourceFactorToBase = conv.conversionFactor.toString()
              targetFactorToBase = '1'
            } else {
              sourceFactorToBase = '1'
              targetFactorToBase = conv.conversionFactor.toString()
            }
          }
        }
      }

      return computeChannelVariantAvailability({
        productVariantId: vid,
        inventoryTracked: true,
        policyType: policy.inventoryPolicy,
        safetyStock: policy.safetyStock,
        bufferQuantity: policy.bufferQuantity,
        maxSellableQuantity: policy.maxSellableQuantity,
        allowNegativeStock: false,
        sourceFactorToBase,
        targetFactorToBase,
        warehouses: locations.map((loc) => {
          const sum = balanceSumMap.get(
            `${invItem.id.toString()}:${loc.warehouseId.toString()}`
          )
          const alloc = allocationMap.get(`${vid}:${loc.warehouseId.toString()}`)
          return {
            warehouseId: loc.warehouseId.toString(),
            warehouseCode: loc.warehouse.warehouseCode,
            priority: loc.priority,
            onHand: sum ? sum.onHand.toString() : '0',
            reserved: sum ? sum.reserved.toString() : '0',
            allocatedQuantity: alloc?.allocatedQuantity.toString() ?? null,
          }
        }),
      })
    })
  }

  async applyAllocationInTx(
    tx: Prisma.TransactionClient,
    params: {
      companyId: bigint
      channelId: string
      warehouseId: bigint
      productVariantId: bigint
      allocatedQuantity: string
      priority: number
      isActive: boolean
      actorEmployeeId: bigint
      authUserId: string | null
    }
  ): Promise<SalesChannelInventoryAllocationDto> {
    const existing = await tx.salesChannelInventoryAllocation.findUnique({
      where: {
        salesChannelId_warehouseId_productVariantId: {
          salesChannelId: params.channelId,
          warehouseId: params.warehouseId,
          productVariantId: params.productVariantId,
        },
      },
    })

    const row = await tx.salesChannelInventoryAllocation.upsert({
      where: {
        salesChannelId_warehouseId_productVariantId: {
          salesChannelId: params.channelId,
          warehouseId: params.warehouseId,
          productVariantId: params.productVariantId,
        },
      },
      update: {
        allocatedQuantity: new Prisma.Decimal(params.allocatedQuantity),
        priority: params.priority,
        isActive: params.isActive,
        updatedByEmployeeId: params.actorEmployeeId,
      },
      create: {
        companyId: params.companyId,
        salesChannelId: params.channelId,
        warehouseId: params.warehouseId,
        productVariantId: params.productVariantId,
        allocatedQuantity: new Prisma.Decimal(params.allocatedQuantity),
        priority: params.priority,
        isActive: params.isActive,
        createdByEmployeeId: params.actorEmployeeId,
        updatedByEmployeeId: params.actorEmployeeId,
      },
      include: ALLOCATION_INCLUDE,
    })

    await salesChannelAuditService.recordInTx(tx, {
      companyId: params.companyId,
      salesChannelId: params.channelId,
      warehouseId: params.warehouseId,
      actorEmployeeId: params.actorEmployeeId,
      actorAuthId: params.authUserId,
      entityType: 'SALES_CHANNEL_INVENTORY_ALLOCATION',
      entityId: row.id,
      action: existing ? 'UPDATED' : 'CREATED',
      previousValues: existing
        ? {
            allocatedQuantity: existing.allocatedQuantity.toString(),
            priority: existing.priority,
            isActive: existing.isActive,
          }
        : null,
      newValues: {
        warehouseId: params.warehouseId.toString(),
        productVariantId: params.productVariantId.toString(),
        allocatedQuantity: row.allocatedQuantity.toString(),
        priority: row.priority,
        isActive: row.isActive,
      },
    })

    return this.mapAllocationDto(row)
  }

  private mapPolicyDto(row: {
    id: string
    salesChannelId: string
    inventoryPolicy: string
    safetyStock: Prisma.Decimal
    bufferQuantity: Prisma.Decimal
    maxSellableQuantity: Prisma.Decimal | null
    allowNegativeStock: boolean
    createdAt: Date
    updatedAt: Date
  }): SalesChannelInventoryPolicyDto {
    return {
      id: row.id,
      salesChannelId: row.salesChannelId,
      inventoryPolicy: row.inventoryPolicy as SalesChannelInventoryPolicyType,
      safetyStock: row.safetyStock.toString(),
      bufferQuantity: row.bufferQuantity.toString(),
      maxSellableQuantity: row.maxSellableQuantity?.toString() ?? null,
      allowNegativeStock: false,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private mapAllocationDto(row: {
    id: string
    companyId: bigint
    salesChannelId: string
    warehouseId: bigint
    productVariantId: bigint
    allocatedQuantity: Prisma.Decimal
    priority: number
    isActive: boolean
    createdAt: Date
    updatedAt: Date
    warehouse: { warehouseCode: string; name: string }
    productVariant: { sku: string; variantName: string }
  }): SalesChannelInventoryAllocationDto {
    return {
      id: row.id,
      companyId: row.companyId.toString(),
      salesChannelId: row.salesChannelId,
      warehouseId: row.warehouseId.toString(),
      warehouseCode: row.warehouse.warehouseCode,
      warehouseName: row.warehouse.name,
      productVariantId: row.productVariantId.toString(),
      variantSku: row.productVariant.sku,
      variantName: row.productVariant.variantName,
      allocatedQuantity: row.allocatedQuantity.toString(),
      priority: row.priority,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }
}

export const salesChannelInventoryService = new SalesChannelInventoryService()

// Register dual-control approval executor for ALLOCATION_OVERRIDE
salesChannelApprovalService.registerExecutor('ALLOCATION_OVERRIDE', async (tx, req) => {
  const payload = req.requestedPayload as {
    warehouseId?: string
    productVariantId?: string
    allocatedQuantity?: string
    priority?: number
    isActive?: boolean
  }
  if (!payload.warehouseId || !payload.productVariantId || !payload.allocatedQuantity) {
    throw new SalesChannelInventoryError(
      'Invalid ALLOCATION_OVERRIDE payload.',
      'INVALID_PAYLOAD'
    )
  }
  await salesChannelInventoryService.applyAllocationInTx(tx, {
    companyId: req.companyId,
    channelId: req.salesChannelId,
    warehouseId: BigInt(payload.warehouseId),
    productVariantId: BigInt(payload.productVariantId),
    allocatedQuantity: payload.allocatedQuantity,
    priority: payload.priority ?? 100,
    isActive: payload.isActive ?? true,
    actorEmployeeId: req.approverEmployeeId,
    authUserId: null,
  })
})

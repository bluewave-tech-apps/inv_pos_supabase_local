/**
 * Inventory Items Master Service
 * Feature: 006-inventory-items-tracking
 */

import { prisma } from '@/lib/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import {
  CreateInventoryItemSchema,
  UpdateInventoryItemSchema,
  InventoryItemFilterSchema,
  QuickOnboardInventoryItemSchema,
  type CreateInventoryItemInput,
  type UpdateInventoryItemInput,
  type InventoryItemFilterInput,
  type QuickOnboardInventoryItemInput,
} from '../schemas/inventory-item.schema'
import type {
  InventoryItemDetailDto,
  InventoryItemSummaryDto,
  PaginatedInventoryItemsDto,
  StockableVariantLookupDto,
  ResolvedInventoryItemDto,
  QuickOnboardInventoryItemResult,
} from '../types/inventory-items.types'
import { recordInventoryAuditLog } from './inventory-audit.service'

const STOCKABLE_PRODUCT_TYPES = new Set(['STOCKABLE', 'CONSUMABLE'])

function formatEmployeeName(emp?: { firstName: string; lastName: string } | null): string | null {
  if (!emp) return null
  return `${emp.firstName} ${emp.lastName}`.trim()
}

export async function listInventoryItems(
  companyId: bigint,
  rawFilter?: Partial<InventoryItemFilterInput>
): Promise<PaginatedInventoryItemsDto> {
  const filter = InventoryItemFilterSchema.parse(rawFilter ?? {})
  const where: Prisma.InventoryItemWhereInput = {
    companyId,
  }

  if (filter.status) {
    where.status = filter.status
  }
  if (filter.productVariantId) {
    where.productVariantId = BigInt(filter.productVariantId)
  }
  if (filter.stockUomId) {
    where.stockUomId = BigInt(filter.stockUomId)
  }
  if (filter.search && filter.search.trim()) {
    const q = filter.search.trim()
    where.OR = [
      { inventoryCode: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { productVariant: { variantName: { contains: q, mode: 'insensitive' } } },
      { productVariant: { variantCode: { contains: q, mode: 'insensitive' } } },
      { productVariant: { sku: { contains: q, mode: 'insensitive' } } },
      { productVariant: { product: { name: { contains: q, mode: 'insensitive' } } } },
    ]
  }

  const orderBy: Prisma.InventoryItemOrderByWithRelationInput = {
    [filter.sortBy]: filter.sortOrder,
  }

  const [total, rows] = await Promise.all([
    prisma.inventoryItem.count({ where }),
    prisma.inventoryItem.findMany({
      where,
      orderBy,
      skip: (filter.page - 1) * filter.pageSize,
      take: filter.pageSize,
      include: {
        productVariant: {
          include: {
            product: { select: { name: true } },
          },
        },
        stockUom: { select: { id: true, code: true, name: true } },
        trackingPolicy: true,
        warehouseSettings: {
          where: { isActive: true },
          include: {
            warehouse: { select: { id: true, warehouseCode: true, name: true } },
          },
        },
        reorderPolicies: {
          where: { warehouseId: null, isActive: true },
          select: { id: true },
        },
      },
    }),
  ])

  const items: InventoryItemSummaryDto[] = rows.map((row) => {
    const defaultWh = row.warehouseSettings.find((w) => w.isDefault && w.isActive)
    return {
      id: row.id.toString(),
      inventoryCode: row.inventoryCode,
      productVariantId: row.productVariantId.toString(),
      productName: row.productVariant.product.name,
      variantName: row.productVariant.variantName,
      variantCode: row.productVariant.variantCode,
      sku: row.productVariant.sku,
      stockUomId: row.stockUom.id.toString(),
      stockUomCode: row.stockUom.code,
      stockUomName: row.stockUom.name,
      status: row.status,
      isBatchTracked: row.trackingPolicy?.isBatchTracked ?? false,
      isSerialTracked: row.trackingPolicy?.isSerialTracked ?? false,
      isExpiryTracked: row.trackingPolicy?.isExpiryTracked ?? false,
      issueStrategy: row.trackingPolicy?.issueStrategy ?? 'FIFO',
      warehouseAssignmentCount: row.warehouseSettings.length,
      hasCompanyDefaultReorder: row.reorderPolicies.length > 0,
      defaultWarehouseName: defaultWh ? defaultWh.warehouse.name : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  })

  return {
    items,
    total,
    page: filter.page,
    pageSize: filter.pageSize,
    totalPages: Math.max(1, Math.ceil(total / filter.pageSize)),
  }
}

export async function getInventoryItemById(
  companyId: bigint,
  itemId: bigint
): Promise<InventoryItemDetailDto> {
  const row = await prisma.inventoryItem.findFirst({
    where: { id: itemId, companyId },
    include: {
      productVariant: {
        include: {
          product: { select: { name: true } },
        },
      },
      stockUom: { select: { id: true, code: true, name: true } },
      trackingPolicy: true,
      warehouseSettings: {
        where: { isActive: true },
        include: {
          warehouse: { select: { id: true, warehouseCode: true, name: true } },
        },
      },
      reorderPolicies: {
        where: { warehouseId: null, isActive: true },
        select: { id: true },
      },
      createdByEmployee: { select: { firstName: true, lastName: true } },
      updatedByEmployee: { select: { firstName: true, lastName: true } },
    },
  })

  if (!row) {
    throw new Error('Inventory item not found in company')
  }

  const defaultWh = row.warehouseSettings.find((w) => w.isDefault && w.isActive)

  return {
    id: row.id.toString(),
    inventoryCode: row.inventoryCode,
    productVariantId: row.productVariantId.toString(),
    productName: row.productVariant.product.name,
    variantName: row.productVariant.variantName,
    variantCode: row.productVariant.variantCode,
    sku: row.productVariant.sku,
    stockUomId: row.stockUom.id.toString(),
    stockUomCode: row.stockUom.code,
    stockUomName: row.stockUom.name,
    status: row.status,
    description: row.description,
    isBatchTracked: row.trackingPolicy?.isBatchTracked ?? false,
    isSerialTracked: row.trackingPolicy?.isSerialTracked ?? false,
    isExpiryTracked: row.trackingPolicy?.isExpiryTracked ?? false,
    issueStrategy: row.trackingPolicy?.issueStrategy ?? 'FIFO',
    warehouseAssignmentCount: row.warehouseSettings.length,
    hasCompanyDefaultReorder: row.reorderPolicies.length > 0,
    defaultWarehouseName: defaultWh ? defaultWh.warehouse.name : null,
    trackingPolicy: row.trackingPolicy
      ? {
          id: row.trackingPolicy.id.toString(),
          isBatchTracked: row.trackingPolicy.isBatchTracked,
          isSerialTracked: row.trackingPolicy.isSerialTracked,
          isExpiryTracked: row.trackingPolicy.isExpiryTracked,
          isMfgDateTracked: row.trackingPolicy.isMfgDateTracked,
          issueStrategy: row.trackingPolicy.issueStrategy,
          minShelfLifeDays: row.trackingPolicy.minShelfLifeDays,
          requireSupplierBatch: row.trackingPolicy.requireSupplierBatch,
        }
      : {
          id: '0',
          isBatchTracked: false,
          isSerialTracked: false,
          isExpiryTracked: false,
          isMfgDateTracked: false,
          issueStrategy: 'FIFO',
          minShelfLifeDays: 0,
          requireSupplierBatch: false,
        },
    defaultWarehouse: defaultWh
      ? {
          warehouseId: defaultWh.warehouse.id.toString(),
          warehouseCode: defaultWh.warehouse.warehouseCode,
          warehouseName: defaultWh.warehouse.name,
        }
      : null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdByEmployeeName: formatEmployeeName(row.createdByEmployee),
    updatedByEmployeeName: formatEmployeeName(row.updatedByEmployee),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function sanitizeInventoryCode(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return (cleaned || 'ITEM').slice(0, 40)
}

async function generateUniqueInventoryCode(
  tx: Prisma.TransactionClient,
  companyId: bigint,
  baseCode: string
): Promise<string> {
  const candidate = sanitizeInventoryCode(baseCode)
  const existing = await tx.inventoryItem.findUnique({
    where: { companyId_inventoryCode: { companyId, inventoryCode: candidate } },
    select: { id: true },
  })
  if (!existing) return candidate

  for (let i = 1; i <= 20; i++) {
    const suffix = `-${i}`
    const next = `${candidate.slice(0, 40 - suffix.length)}${suffix}`
    const conflict = await tx.inventoryItem.findUnique({
      where: { companyId_inventoryCode: { companyId, inventoryCode: next } },
      select: { id: true },
    })
    if (!conflict) return next
  }

  const rand = Date.now().toString().slice(-6)
  return `${candidate.slice(0, 33)}-${rand}`
}

async function generateUniqueVariantField(
  tx: Prisma.TransactionClient,
  companyId: bigint,
  field: 'sku' | 'variantCode',
  baseValue: string
): Promise<string> {
  const maxLen = field === 'sku' ? 50 : 40
  const trimmed = baseValue.trim().slice(0, maxLen)
  const existing = await tx.productVariant.findFirst({
    where:
      field === 'sku'
        ? { companyId, sku: trimmed }
        : { companyId, variantCode: trimmed },
    select: { id: true },
  })
  if (!existing) return trimmed

  for (let i = 1; i <= 20; i++) {
    const suffix = `-DEF${i === 1 ? '' : i}`
    const next = `${trimmed.slice(0, maxLen - suffix.length)}${suffix}`
    const conflict = await tx.productVariant.findFirst({
      where:
        field === 'sku'
          ? { companyId, sku: next }
          : { companyId, variantCode: next },
      select: { id: true },
    })
    if (!conflict) return next
  }

  const rand = Date.now().toString().slice(-5)
  return `${trimmed.slice(0, maxLen - 6)}-${rand}`
}

interface CreateInventoryItemInTxParams {
  companyId: bigint
  variant: {
    id: bigint
    productId: bigint
    variantCode: string
    baseUomId: bigint | null
    isActive: boolean
    product: {
      productType: string
      baseUomId: bigint
      trackBatchLot: boolean
      trackSerialNumber: boolean
      trackExpiration: boolean
    }
  }
  inventoryCode: string
  stockUomId: bigint
  description?: string | null
  trackingPolicy?: CreateInventoryItemInput['trackingPolicy']
  actorEmployeeId?: bigint | null
  changeReason: string
}

async function createInventoryItemRecordInTx(
  tx: Prisma.TransactionClient,
  params: CreateInventoryItemInTxParams
): Promise<bigint> {
  const { companyId, variant, inventoryCode, stockUomId, description, trackingPolicy, actorEmployeeId, changeReason } = params

  if (!variant.isActive) {
    throw new Error('Cannot create inventory item for an inactive product variant')
  }
  if (!STOCKABLE_PRODUCT_TYPES.has(variant.product.productType)) {
    throw new Error(
      `Non-stock product variant (type: ${variant.product.productType}) cannot be tracked in inventory`
    )
  }

  // Check for duplicate inventory item on this variant in the same company
  const existingByVariant = await tx.inventoryItem.findUnique({
    where: {
      companyId_productVariantId: {
        companyId,
        productVariantId: variant.id,
      },
    },
  })
  if (existingByVariant) {
    throw new Error(
      `Duplicate inventory item: Variant '${variant.variantCode}' already has inventory item '${existingByVariant.inventoryCode}'`
    )
  }

  // Check for duplicate inventory code in the company
  const existingByCode = await tx.inventoryItem.findUnique({
    where: {
      companyId_inventoryCode: {
        companyId,
        inventoryCode,
      },
    },
  })
  if (existingByCode) {
    throw new Error(`Inventory code '${inventoryCode}' is already in use within the company`)
  }

  // Verify Stock UOM exists and is compatible with product base UOM
  const stockUom = await tx.unitOfMeasure.findFirst({
    where: { id: stockUomId, isActive: true },
  })
  if (!stockUom) {
    throw new Error('Selected stock Unit of Measure does not exist or is inactive')
  }

  const effectiveBaseUomId = variant.baseUomId ?? variant.product.baseUomId
  if (stockUom.id !== effectiveBaseUomId) {
    const baseUom = await tx.unitOfMeasure.findUnique({ where: { id: effectiveBaseUomId } })
    const hasExplicitConversion = await tx.productUnitConversion.findFirst({
      where: {
        companyId,
        productId: variant.productId,
        isActive: true,
        OR: [
          { fromUomId: stockUom.id, toUomId: effectiveBaseUomId },
          { fromUomId: effectiveBaseUomId, toUomId: stockUom.id },
        ],
      },
    })

    const sameCategory = baseUom && baseUom.categoryId === stockUom.categoryId
    if (!hasExplicitConversion && !sameCategory) {
      throw new Error(
        `Incompatible Unit of Measure: Stock UOM '${stockUom.code}' has no valid conversion ratio to base UOM`
      )
    }
  }

  // Create inventory item master record
  const item = await tx.inventoryItem.create({
    data: {
      companyId,
      productVariantId: variant.id,
      inventoryCode,
      stockUomId,
      status: 'ACTIVE',
      description: description ?? null,
      createdByEmployeeId: actorEmployeeId ?? null,
      updatedByEmployeeId: actorEmployeeId ?? null,
    },
  })

  // Create 1:1 tracking policy record
  const policyData = trackingPolicy ?? {
    isBatchTracked: variant.product.trackBatchLot,
    isSerialTracked: variant.product.trackSerialNumber,
    isExpiryTracked: variant.product.trackExpiration,
    isMfgDateTracked: false,
    issueStrategy:
      variant.product.trackBatchLot && variant.product.trackExpiration ? 'FEFO' : 'FIFO',
    minShelfLifeDays: 0,
    requireSupplierBatch: false,
  }

  const createdPolicy = await tx.inventoryItemTrackingPolicy.create({
    data: {
      inventoryItemId: item.id,
      isBatchTracked: policyData.isBatchTracked ?? false,
      isSerialTracked: policyData.isSerialTracked ?? false,
      isExpiryTracked: policyData.isExpiryTracked ?? false,
      isMfgDateTracked: policyData.isMfgDateTracked ?? false,
      issueStrategy: policyData.issueStrategy ?? 'FIFO',
      minShelfLifeDays: policyData.minShelfLifeDays ?? 0,
      requireSupplierBatch: policyData.requireSupplierBatch ?? false,
    },
  })

  // Record immutable audit log
  await recordInventoryAuditLog(
    {
      companyId,
      entityType: 'InventoryItem',
      entityId: item.id,
      action: 'CREATE',
      previousData: null,
      newData: {
        inventoryCode: item.inventoryCode,
        productVariantId: item.productVariantId.toString(),
        stockUomId: item.stockUomId.toString(),
        status: item.status,
        trackingPolicy: {
          isBatchTracked: createdPolicy.isBatchTracked,
          isSerialTracked: createdPolicy.isSerialTracked,
          isExpiryTracked: createdPolicy.isExpiryTracked,
          issueStrategy: createdPolicy.issueStrategy,
        },
      },
      actorEmployeeId,
      changeReason,
    },
    tx
  )

  return item.id
}

/**
 * Resolve an existing InventoryItem for a Product + optional ProductVariant.
 * For standalone products (variantId = null), checks active variants of the product.
 */
export async function resolveInventoryItemForCatalogLine(
  companyId: bigint,
  productId: bigint,
  variantId?: bigint | null,
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<ResolvedInventoryItemDto | null> {
  if (variantId) {
    const item = await db.inventoryItem.findFirst({
      where: {
        companyId,
        productVariantId: variantId,
        isArchived: false,
      },
      select: {
        id: true,
        inventoryCode: true,
        productVariantId: true,
        stockUomId: true,
        status: true,
      },
    })
    if (!item) return null
    return {
      id: item.id.toString(),
      inventoryCode: item.inventoryCode,
      productVariantId: item.productVariantId.toString(),
      stockUomId: item.stockUomId.toString(),
      status: item.status,
    }
  }

  const candidates = await db.inventoryItem.findMany({
    where: {
      companyId,
      isArchived: false,
      productVariant: {
        productId,
        deletedAt: null,
        isActive: true,
      },
    },
    orderBy: { id: 'asc' },
    take: 2,
    select: {
      id: true,
      inventoryCode: true,
      productVariantId: true,
      stockUomId: true,
      status: true,
    },
  })

  // Unambiguous match (1:1 standalone product default variant)
  if (candidates.length === 1) {
    const item = candidates[0]
    return {
      id: item.id.toString(),
      inventoryCode: item.inventoryCode,
      productVariantId: item.productVariantId.toString(),
      stockUomId: item.stockUomId.toString(),
      status: item.status,
    }
  }

  return null
}

/**
 * Quick-onboard an InventoryItem from Purchasing / Receiving workflows.
 * Automatically provisions a default ProductVariant for standalone products (hasVariants = false)
 * that do not yet have a variant row, and optionally assigns the receiving warehouse.
 */
export async function quickOnboardInventoryItem(
  companyId: bigint,
  rawInput: QuickOnboardInventoryItemInput,
  actorEmployeeId?: bigint | null
): Promise<QuickOnboardInventoryItemResult> {
  const input = QuickOnboardInventoryItemSchema.parse(rawInput)
  const productId = BigInt(input.productId)
  const requestedVariantId = input.variantId ? BigInt(input.variantId) : null
  const requestedWarehouseId = input.warehouseId ? BigInt(input.warehouseId) : null

  const txResult = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: productId, companyId, deletedAt: null },
    })
    if (!product) {
      throw new Error('Product not found in the company catalog')
    }
    if (!STOCKABLE_PRODUCT_TYPES.has(product.productType)) {
      throw new Error(
        `Non-stock product (type: ${product.productType}) cannot be tracked in inventory`
      )
    }

    let createdNewVariant = false
    let variant = requestedVariantId
      ? await tx.productVariant.findFirst({
          where: { id: requestedVariantId, productId, companyId, deletedAt: null },
          include: { product: true },
        })
      : await tx.productVariant.findFirst({
          where: { productId, companyId, deletedAt: null, isActive: true },
          orderBy: { id: 'asc' },
          include: { product: true },
        })

    if (requestedVariantId && !variant) {
      throw new Error('Selected product variant was not found for this product')
    }

    if (!variant) {
      if (product.hasVariants) {
        throw new Error(
          `Product '${product.name}' uses variants; please select a specific variant before onboarding into inventory`
        )
      }

      const sku = await generateUniqueVariantField(tx, companyId, 'sku', product.primarySku)
      const variantCode = await generateUniqueVariantField(
        tx,
        companyId,
        'variantCode',
        `${product.productCode}-DEF`
      )

      variant = await tx.productVariant.create({
        data: {
          companyId,
          productId: product.id,
          variantCode,
          variantName: product.name,
          variantNameAr: product.nameAr,
          sku,
          baseUomId: product.baseUomId,
          isActive: true,
        },
        include: { product: true },
      })
      createdNewVariant = true
    }

    // Check if an InventoryItem already exists for this variant (idempotent resolution)
    const existingItem = await tx.inventoryItem.findUnique({
      where: {
        companyId_productVariantId: {
          companyId,
          productVariantId: variant.id,
        },
      },
    })

    let inventoryItemId: bigint
    let createdNewInventoryItem = false

    if (existingItem) {
      inventoryItemId = existingItem.id
    } else {
      const code = input.inventoryCode
        ? input.inventoryCode.trim()
        : await generateUniqueInventoryCode(tx, companyId, `INV-${variant.sku || product.primarySku}`)
      const stockUomId = input.stockUomId
        ? BigInt(input.stockUomId)
        : (variant.baseUomId ?? product.baseUomId)

      inventoryItemId = await createInventoryItemRecordInTx(tx, {
        companyId,
        variant,
        inventoryCode: code,
        stockUomId,
        description: input.description ?? null,
        trackingPolicy: input.trackingPolicy,
        actorEmployeeId,
        changeReason: 'Quick-onboarded inventory item during purchasing/receiving',
      })
      createdNewInventoryItem = true
    }

    // Optionally ensure receiving warehouse assignment
    if (requestedWarehouseId && input.assignWarehouse) {
      const warehouse = await tx.warehouse.findFirst({
        where: {
          id: requestedWarehouseId,
          branch: { companyId, isActive: true },
          warehouseStatus: { isActive: true },
        },
      })
      if (warehouse) {
        await tx.inventoryItemWarehouseSetting.upsert({
          where: {
            inventoryItemId_warehouseId: {
              inventoryItemId,
              warehouseId: warehouse.id,
            },
          },
          update: {
            isReceivingAllowed: true,
            isPurchasingAllowed: true,
            isActive: true,
          },
          create: {
            companyId,
            inventoryItemId,
            warehouseId: warehouse.id,
            isDefault: false,
            isReceivingAllowed: true,
            isIssuingAllowed: true,
            isTransferAllowed: true,
            isPurchasingAllowed: true,
            isActive: true,
            notes: 'Auto-assigned during receiving quick-onboard',
          },
        })
      }
    }

    return {
      inventoryItemId,
      variantId: variant.id.toString(),
      createdNewVariant,
      createdNewInventoryItem,
    }
  })

  const item = await getInventoryItemById(companyId, txResult.inventoryItemId)
  return {
    item,
    variantId: txResult.variantId,
    createdNewVariant: txResult.createdNewVariant,
    createdNewInventoryItem: txResult.createdNewInventoryItem,
  }
}

export async function createInventoryItem(
  companyId: bigint,
  rawInput: CreateInventoryItemInput,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemDetailDto> {
  const input = CreateInventoryItemSchema.parse(rawInput)
  const variantId = BigInt(input.productVariantId)
  const stockUomId = BigInt(input.stockUomId)

  const createdId = await prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findFirst({
      where: {
        id: variantId,
        companyId,
        deletedAt: null,
      },
      include: {
        product: true,
      },
    })

    if (!variant) {
      throw new Error('Product variant not found in the company catalog')
    }

    return createInventoryItemRecordInTx(tx, {
      companyId,
      variant,
      inventoryCode: input.inventoryCode,
      stockUomId,
      description: input.description ?? null,
      trackingPolicy: input.trackingPolicy,
      actorEmployeeId,
      changeReason: 'Initial inventory item creation',
    })
  })

  return getInventoryItemById(companyId, createdId)
}

export async function updateInventoryItem(
  companyId: bigint,
  rawInput: UpdateInventoryItemInput,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemDetailDto> {
  const input = UpdateInventoryItemSchema.parse(rawInput)
  const itemId = BigInt(input.id)

  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItem.findFirst({
      where: { id: itemId, companyId },
    })
    if (!existing) {
      throw new Error('Inventory item not found')
    }
    if (existing.isArchived || existing.status === 'ARCHIVED') {
      throw new Error('Archived inventory items are read-only and cannot be modified')
    }

    if (input.inventoryCode && input.inventoryCode !== existing.inventoryCode) {
      const codeConflict = await tx.inventoryItem.findUnique({
        where: {
          companyId_inventoryCode: {
            companyId,
            inventoryCode: input.inventoryCode,
          },
        },
      })
      if (codeConflict) {
        throw new Error(`Inventory code '${input.inventoryCode}' is already in use`)
      }
    }

    if (input.status === 'ARCHIVED') {
      throw new Error('Use the dedicated archive operation to archive an inventory item')
    }

    const updated = await tx.inventoryItem.update({
      where: { id: itemId },
      data: {
        inventoryCode: input.inventoryCode ?? existing.inventoryCode,
        stockUomId: input.stockUomId ? BigInt(input.stockUomId) : existing.stockUomId,
        description: input.description !== undefined ? input.description : existing.description,
        status: input.status ?? existing.status,
        updatedByEmployeeId: actorEmployeeId ?? null,
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'InventoryItem',
        entityId: updated.id,
        action: input.status && input.status !== existing.status ? 'STATUS_CHANGE' : 'UPDATE',
        previousData: {
          inventoryCode: existing.inventoryCode,
          stockUomId: existing.stockUomId.toString(),
          description: existing.description,
          status: existing.status,
        },
        newData: {
          inventoryCode: updated.inventoryCode,
          stockUomId: updated.stockUomId.toString(),
          description: updated.description,
          status: updated.status,
        },
        actorEmployeeId,
        changeReason: input.changeReason ?? 'Inventory item update',
      },
      tx
    )
  })

  return getInventoryItemById(companyId, itemId)
}

export async function archiveInventoryItem(
  companyId: bigint,
  itemId: bigint,
  changeReason?: string,
  actorEmployeeId?: bigint | null
): Promise<InventoryItemDetailDto> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.inventoryItem.findFirst({
      where: { id: itemId, companyId },
      include: {
        productVariant: { select: { productId: true } },
        batches: { where: { status: 'ACTIVE' }, select: { id: true } },
        serialNumbers: {
          where: { status: { in: ['IN_STOCK', 'RESERVED'] } },
          select: { id: true },
        },
      },
    })

    if (!existing) {
      throw new Error('Inventory item not found')
    }

    if (existing.isArchived || existing.status === 'ARCHIVED') {
      throw new Error('Inventory item is already archived')
    }

    // Check open operational dependencies: active in-stock/reserved serials, active batches, or stock ledger movements
    if (existing.serialNumbers.length > 0) {
      throw new Error(
        `Cannot archive inventory item: ${existing.serialNumbers.length} serialized units are currently IN_STOCK or RESERVED`
      )
    }

    if (existing.batches.length > 0) {
      throw new Error(
        `Cannot archive inventory item: ${existing.batches.length} active batches exist. Deplete or close active batches first.`
      )
    }

    const stockMovementCount = await tx.stockMovement.count({
      where: { productId: existing.productVariant.productId },
    })
    if (stockMovementCount > 0) {
      throw new Error(
        'Cannot archive inventory item with historical stock ledger movements; deactivate the item (INACTIVE) instead'
      )
    }

    const archived = await tx.inventoryItem.update({
      where: { id: itemId },
      data: {
        status: 'ARCHIVED',
        isArchived: true,
        archivedAt: new Date(),
        archivedByEmployeeId: actorEmployeeId ?? null,
        updatedByEmployeeId: actorEmployeeId ?? null,
      },
    })

    await recordInventoryAuditLog(
      {
        companyId,
        entityType: 'InventoryItem',
        entityId: archived.id,
        action: 'ARCHIVE',
        previousData: {
          status: existing.status,
          isArchived: existing.isArchived,
        },
        newData: {
          status: archived.status,
          isArchived: archived.isArchived,
          archivedAt: archived.archivedAt?.toISOString(),
        },
        actorEmployeeId,
        changeReason: changeReason ?? 'Archived inventory item',
      },
      tx
    )
  })

  return getInventoryItemById(companyId, itemId)
}

export async function listStockableVariantsForOnboarding(
  companyId: bigint
): Promise<StockableVariantLookupDto[]> {
  const variants = await prisma.productVariant.findMany({
    where: {
      companyId,
      isActive: true,
      deletedAt: null,
      product: {
        deletedAt: null,
        productType: { in: ['STOCKABLE', 'CONSUMABLE'] },
      },
    },
    include: {
      product: {
        include: {
          baseUom: { select: { id: true, code: true, name: true } },
        },
      },
      baseUom: { select: { id: true, code: true, name: true } },
      inventoryItems: {
        where: { companyId },
        select: { id: true },
      },
    },
    orderBy: { variantCode: 'asc' },
    take: 200,
  })

  return variants.map((v) => {
    const uom = v.baseUom ?? v.product.baseUom
    return {
      id: v.id.toString(),
      productId: v.productId.toString(),
      productName: v.product.name,
      productType: v.product.productType,
      variantCode: v.variantCode,
      variantName: v.variantName,
      sku: v.sku,
      baseUomId: uom.id.toString(),
      baseUomCode: uom.code,
      baseUomName: uom.name,
      alreadyTracked: v.inventoryItems.length > 0,
    }
  })
}


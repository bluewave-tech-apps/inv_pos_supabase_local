/**
 * Precision Decimal.js channel inventory availability, allocation capping,
 * UOM scaling, and strict non-negative clamping utilities.
 * Never allows negative sellable stock (allowNegativeStock is unconditionally false).
 */

import Decimal from 'decimal.js'
import { convertUnitQuantity, toDecimal } from '@/lib/math/decimal'
import type {
  ChannelAvailabilityItemDto,
  ChannelWarehouseAvailabilityDto,
  SalesChannelInventoryPolicyType,
} from '../types/sales-channels.types'

const ZERO = new Decimal(0)

export type DecimalInput = Decimal | string | number

export interface WarehouseStockSnapshotInput {
  warehouseId: string
  warehouseCode: string
  priority: number
  onHand: DecimalInput
  reserved: DecimalInput
  /** Optional channel soft-allocation limit for this warehouse + variant */
  allocatedQuantity?: DecimalInput | null
}

export interface ComputeChannelAvailabilityInput {
  productVariantId: string
  inventoryTracked: boolean
  policyType: SalesChannelInventoryPolicyType
  safetyStock: DecimalInput
  bufferQuantity: DecimalInput
  maxSellableQuantity?: DecimalInput | null
  allowNegativeStock: false
  warehouses: WarehouseStockSnapshotInput[]
  /** Optional source (base) factorToBase & target display UOM factorToBase */
  sourceFactorToBase?: DecimalInput
  targetFactorToBase?: DecimalInput
}

/** Clamps any Decimal value to >= 0. */
export function clampNonNegative(value: DecimalInput): Decimal {
  const dec = toDecimal(value)
  return Decimal.max(ZERO, dec)
}

/** Computes strictly non-negative Available = max(0, On Hand - Reserved). */
export function computeCentralAvailable(
  onHand: DecimalInput,
  reserved: DecimalInput
): Decimal {
  return clampNonNegative(toDecimal(onHand).minus(toDecimal(reserved)))
}

/** Computes capped allocation limit min(centralAvailable, max(0, allocatedCap)). */
export function computeCappedAllocation(
  centralAvailable: DecimalInput,
  allocatedCap: DecimalInput
): Decimal {
  const avail = clampNonNegative(centralAvailable)
  const cap = clampNonNegative(allocatedCap)
  return Decimal.min(avail, cap)
}

/**
 * Computes sellable availability for a single variant across prioritized channel warehouses.
 * Enforces:
 * - allowNegativeStock MUST remain false (throws fail-closed otherwise).
 * - SHARED: pools sum(max(0, onHand - reserved)) across active warehouses.
 * - ALLOCATED: caps each warehouse with min(centralAvailable, allocatedQuantity); if no allocation
 *   exists for any warehouse in ALLOCATED mode, allocated cap for unallocated warehouses is 0.
 * - PRIORITY_BASED: orders by warehouse priority ASC, consuming safetyStock + bufferQuantity once
 *   across the prioritized chain so primary warehouses absorb buffer first.
 */
export function computeChannelVariantAvailability(
  input: ComputeChannelAvailabilityInput
): ChannelAvailabilityItemDto {
  if (input.allowNegativeStock !== false) {
    throw new Error('ALLOW_NEGATIVE_STOCK_FORBIDDEN')
  }

  const safety = clampNonNegative(input.safetyStock)
  const buffer = clampNonNegative(input.bufferQuantity)
  const effectiveSafetyAndBuffer = safety.plus(buffer)
  const maxSellable =
    input.maxSellableQuantity !== null && input.maxSellableQuantity !== undefined
      ? clampNonNegative(input.maxSellableQuantity)
      : null

  const sortedWarehouses = [...input.warehouses].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority
    return a.warehouseCode.localeCompare(b.warehouseCode)
  })

  let centralOnHandSum = ZERO
  let centralReservedSum = ZERO
  let totalAllocatedCap = ZERO
  let hasAnyAllocation = false
  let rawPoolSum = ZERO

  const precomputed = sortedWarehouses.map((wh) => {
    const onHand = clampNonNegative(wh.onHand)
    const reserved = clampNonNegative(wh.reserved)
    const centralAvailable = computeCentralAvailable(onHand, reserved)

    centralOnHandSum = centralOnHandSum.plus(onHand)
    centralReservedSum = centralReservedSum.plus(reserved)

    let effectivePool = centralAvailable
    if (input.policyType === 'ALLOCATED') {
      if (wh.allocatedQuantity !== null && wh.allocatedQuantity !== undefined) {
        hasAnyAllocation = true
        const capped = computeCappedAllocation(centralAvailable, wh.allocatedQuantity)
        totalAllocatedCap = totalAllocatedCap.plus(clampNonNegative(wh.allocatedQuantity))
        effectivePool = capped
      } else {
        effectivePool = ZERO
      }
    } else if (wh.allocatedQuantity !== null && wh.allocatedQuantity !== undefined) {
      hasAnyAllocation = true
      const alloc = clampNonNegative(wh.allocatedQuantity)
      totalAllocatedCap = totalAllocatedCap.plus(alloc)
      effectivePool = Decimal.min(centralAvailable, alloc)
    }

    rawPoolSum = rawPoolSum.plus(effectivePool)

    return {
      warehouseId: wh.warehouseId,
      warehouseCode: wh.warehouseCode,
      priority: wh.priority,
      onHand,
      reserved,
      pool: effectivePool,
    }
  })

  if (!input.inventoryTracked) {
    return {
      productVariantId: input.productVariantId,
      inventoryTracked: false,
      centralOnHand: formatQty(centralOnHandSum),
      centralReserved: formatQty(centralReservedSum),
      channelAllocatedCap: hasAnyAllocation ? formatQty(totalAllocatedCap) : null,
      effectiveSafetyAndBuffer: formatQty(effectiveSafetyAndBuffer),
      sellableQuantity: '0',
      warehouseBreakdown: precomputed.map((w) => ({
        warehouseId: w.warehouseId,
        warehouseCode: w.warehouseCode,
        priority: w.priority,
        onHand: formatQty(w.onHand),
        reserved: formatQty(w.reserved),
        sellable: '0',
      })),
    }
  }

  let remainingDeduction = effectiveSafetyAndBuffer
  let remainingGlobalCap = maxSellable

  const warehouseBreakdown: ChannelWarehouseAvailabilityDto[] = precomputed.map((w) => {
    let whSellable: Decimal
    if (w.pool.lte(remainingDeduction)) {
      remainingDeduction = remainingDeduction.minus(w.pool)
      whSellable = ZERO
    } else {
      whSellable = w.pool.minus(remainingDeduction)
      remainingDeduction = ZERO
    }

    if (remainingGlobalCap !== null) {
      whSellable = Decimal.min(whSellable, remainingGlobalCap)
      remainingGlobalCap = clampNonNegative(remainingGlobalCap.minus(whSellable))
    }

    return {
      warehouseId: w.warehouseId,
      warehouseCode: w.warehouseCode,
      priority: w.priority,
      onHand: formatQty(w.onHand),
      reserved: formatQty(w.reserved),
      sellable: formatQty(applyUomScaling(whSellable, input.sourceFactorToBase, input.targetFactorToBase)),
    }
  })

  let totalSellableBase = clampNonNegative(rawPoolSum.minus(effectiveSafetyAndBuffer))
  if (maxSellable !== null) {
    totalSellableBase = Decimal.min(totalSellableBase, maxSellable)
  }

  const totalSellableConverted = clampNonNegative(
    applyUomScaling(totalSellableBase, input.sourceFactorToBase, input.targetFactorToBase)
  )

  return {
    productVariantId: input.productVariantId,
    inventoryTracked: true,
    centralOnHand: formatQty(centralOnHandSum),
    centralReserved: formatQty(centralReservedSum),
    channelAllocatedCap: hasAnyAllocation ? formatQty(totalAllocatedCap) : null,
    effectiveSafetyAndBuffer: formatQty(
      applyUomScaling(effectiveSafetyAndBuffer, input.sourceFactorToBase, input.targetFactorToBase)
    ),
    sellableQuantity: formatQty(totalSellableConverted),
    warehouseBreakdown,
  }
}

function applyUomScaling(
  quantity: Decimal,
  sourceFactorToBase?: DecimalInput,
  targetFactorToBase?: DecimalInput
): Decimal {
  if (!sourceFactorToBase || !targetFactorToBase) {
    return clampNonNegative(quantity)
  }
  const src = toDecimal(sourceFactorToBase)
  const tgt = toDecimal(targetFactorToBase)
  if (src.lte(0) || tgt.lte(0) || src.equals(tgt)) {
    return clampNonNegative(quantity)
  }
  return clampNonNegative(convertUnitQuantity(quantity, src, tgt))
}

function formatQty(value: Decimal): string {
  const clamped = clampNonNegative(value)
  return clamped.toDecimalPlaces(4, Decimal.ROUND_DOWN).toString()
}

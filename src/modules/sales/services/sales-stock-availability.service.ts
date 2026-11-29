/**
 * Sales Order Stock Balance Availability & Validation Service
 * Checks live StockBalance (On Hand - Reserved for AVAILABLE stock) per (Product, Warehouse)
 * with duplicate-line aggregation and Warehouse/SalesPolicy override rules.
 */

import Decimal from 'decimal.js';
import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ACTIVE_NON_DELETED_WAREHOUSE_WHERE } from '@/modules/warehouse/utils/warehouse-filters';
import { salesPolicyService, type ResolvedSalesPolicy } from './sales-policy.service';

export type StockAvailabilityStatus =
  | 'AVAILABLE'
  | 'NOT_TRACKED'
  | 'INSUFFICIENT_BACKORDER_ALLOWED'
  | 'OUT_OF_STOCK_BACKORDER_ALLOWED'
  | 'INSUFFICIENT_BLOCKED'
  | 'OUT_OF_STOCK_BLOCKED';

export interface WarehouseItemStockDTO {
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  branchId: string;
  isCentral: boolean;
  allowNegativeStock: boolean;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
}

export interface ItemStockAvailabilityDTO {
  inventoryItemId: string;
  sku: string;
  itemName: string;
  uomCode: string;
  productType: string;
  isStockTracked: boolean;
  warehouses: WarehouseItemStockDTO[];
}

export interface StockAvailabilityPolicySummary {
  allowBackorders: boolean;
  insufficientStockPolicy: string;
  requiresManagerApprovalForDiscount: boolean;
  maxUnapprovedDiscountPercent: string;
}

export interface StockAvailabilityLookupResponse {
  items: ItemStockAvailabilityDTO[];
  policy: StockAvailabilityPolicySummary;
}

export interface LineStockValidationResult {
  inventoryItemId: string;
  sku: string;
  itemName: string;
  uomCode: string;
  warehouseId: string;
  warehouseName: string;
  isStockTracked: boolean;
  requestedQuantity: string;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  shortageQuantity: string;
  allowNegativeStock: boolean;
  allowBackorders: boolean;
  canProceed: boolean;
  status: StockAvailabilityStatus;
  lineCount: number;
}

export interface LinesStockValidationSummary {
  isAllValid: boolean;
  results: LineStockValidationResult[];
  blockedViolations: LineStockValidationResult[];
}

const NON_TRACKED_PRODUCT_TYPES = new Set(['SERVICE', 'DIGITAL']);

export function isProductStockTracked(productType?: string | null): boolean {
  if (!productType) return true;
  return !NON_TRACKED_PRODUCT_TYPES.has(productType);
}

interface AggregatedBalance {
  onHand: Decimal;
  reserved: Decimal;
  available: Decimal;
}

function aggregateStockBalanceRows(
  rows: Array<{
    inventoryItemId: bigint;
    warehouseId: bigint;
    quantityOnHand: Prisma.Decimal | string | number;
    quantityReserved: Prisma.Decimal | string | number;
  }>
): Map<string, AggregatedBalance> {
  const map = new Map<string, AggregatedBalance>();

  for (const row of rows) {
    const key = `${row.inventoryItemId.toString()}:${row.warehouseId.toString()}`;
    const onHand = new Decimal(row.quantityOnHand.toString());
    const reserved = new Decimal(row.quantityReserved.toString());
    const available = Decimal.max(0, onHand.minus(reserved));

    const existing = map.get(key);
    if (existing) {
      existing.onHand = existing.onHand.plus(onHand);
      existing.reserved = existing.reserved.plus(reserved);
      existing.available = existing.available.plus(available);
    } else {
      map.set(key, { onHand, reserved, available });
    }
  }

  return map;
}

export class SalesStockAvailabilityService {
  /**
   * Retrieve aggregated live StockBalance availability per (InventoryItem, Warehouse)
   * across all active company warehouses.
   */
  async getItemStockByWarehouses(params: {
    companyId: string | bigint;
    inventoryItemIds: Array<string | bigint>;
    warehouseIds?: Array<string | bigint>;
    salesChannelId?: string | null;
    salesTypeId?: string | null;
    salesTypeCode?: string | null;
  }): Promise<StockAvailabilityLookupResponse> {
    const companyId = BigInt(params.companyId);
    const uniqueItemBigInts = Array.from(
      new Set(params.inventoryItemIds.map((id) => BigInt(id).toString()))
    ).map((id) => BigInt(id));

    if (uniqueItemBigInts.length === 0) {
      const policy = await salesPolicyService.resolveEffectivePolicy({
        companyId,
        salesChannelId: params.salesChannelId ?? null,
        salesTypeId: params.salesTypeId ?? null,
        salesTypeCode: params.salesTypeCode ?? null,
      });
      return {
        items: [],
        policy: {
          allowBackorders: policy.allowBackorders,
          insufficientStockPolicy: policy.insufficientStockPolicy,
          requiresManagerApprovalForDiscount: policy.requiresManagerApprovalForDiscount,
          maxUnapprovedDiscountPercent: policy.maxUnapprovedDiscountPercent,
        },
      };
    }

    const uniqueWhBigInts = params.warehouseIds?.length
      ? Array.from(new Set(params.warehouseIds.map((id) => BigInt(id).toString()))).map((id) =>
          BigInt(id)
        )
      : undefined;

    const [balanceRows, invItems, warehouses, effectivePolicy] = await Promise.all([
      prisma.stockBalance.findMany({
        where: {
          companyId,
          inventoryItemId: { in: uniqueItemBigInts },
          ...(uniqueWhBigInts ? { warehouseId: { in: uniqueWhBigInts } } : {}),
          stockStatus: 'AVAILABLE',
        },
        select: {
          inventoryItemId: true,
          warehouseId: true,
          quantityOnHand: true,
          quantityReserved: true,
        },
      }),
      prisma.inventoryItem.findMany({
        where: { companyId, id: { in: uniqueItemBigInts } },
        include: {
          stockUom: true,
          productVariant: { include: { product: true } },
        },
      }),
      prisma.warehouse.findMany({
        where: {
          branch: { companyId },
          ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
          ...(uniqueWhBigInts ? { id: { in: uniqueWhBigInts } } : {}),
        },
        select: {
          id: true,
          name: true,
          warehouseCode: true,
          branchId: true,
          isCentral: true,
          allowNegativeStock: true,
        },
        orderBy: [{ isCentral: 'desc' }, { name: 'asc' }],
      }),
      salesPolicyService.resolveEffectivePolicy({
        companyId,
        salesChannelId: params.salesChannelId ?? null,
        salesTypeId: params.salesTypeId ?? null,
        salesTypeCode: params.salesTypeCode ?? null,
      }),
    ]);

    const balanceMap = aggregateStockBalanceRows(balanceRows);

    const items: ItemStockAvailabilityDTO[] = invItems.map((inv) => {
      const product = inv.productVariant?.product;
      const variant = inv.productVariant;
      const productType = product?.productType ?? 'STOCKABLE';
      const itemName =
        product && variant && variant.variantName !== 'Default Variant'
          ? `${product.name} - ${variant.variantName}`
          : product?.name || inv.inventoryCode;
      const sku = variant?.sku || inv.inventoryCode;
      const uomCode = inv.stockUom?.code || 'UNIT';
      const itemIdStr = inv.id.toString();

      return {
        inventoryItemId: itemIdStr,
        sku,
        itemName,
        uomCode,
        productType,
        isStockTracked: isProductStockTracked(productType),
        warehouses: warehouses.map((wh) => {
          const whIdStr = wh.id.toString();
          const agg = balanceMap.get(`${itemIdStr}:${whIdStr}`);
          return {
            warehouseId: whIdStr,
            warehouseName: wh.name,
            warehouseCode: wh.warehouseCode,
            branchId: wh.branchId.toString(),
            isCentral: wh.isCentral,
            allowNegativeStock: wh.allowNegativeStock,
            quantityOnHand: (agg?.onHand ?? new Decimal(0)).toFixed(4),
            quantityReserved: (agg?.reserved ?? new Decimal(0)).toFixed(4),
            quantityAvailable: (agg?.available ?? new Decimal(0)).toFixed(4),
          };
        }),
      };
    });

    return {
      items,
      policy: {
        allowBackorders: effectivePolicy.allowBackorders,
        insufficientStockPolicy: effectivePolicy.insufficientStockPolicy,
        requiresManagerApprovalForDiscount: effectivePolicy.requiresManagerApprovalForDiscount,
        maxUnapprovedDiscountPercent: effectivePolicy.maxUnapprovedDiscountPercent,
      },
    };
  }

  /**
   * Validate requested sales order lines against StockBalance, aggregating duplicate
   * (inventoryItemId, warehouseId) pairs and honoring warehouse/policy overrides.
   */
  async validateLinesStockAvailability(
    params: {
      companyId: string | bigint;
      lines: Array<{
        inventoryItemId: string;
        warehouseId: string;
        orderedQuantity: string;
      }>;
      effectivePolicy: ResolvedSalesPolicy;
    },
    tx?: Prisma.TransactionClient
  ): Promise<LinesStockValidationSummary> {
    const db = tx ?? prisma;
    const companyId = BigInt(params.companyId);

    const grouped = new Map<
      string,
      { inventoryItemId: string; warehouseId: string; totalQty: Decimal; lineCount: number }
    >();

    for (const line of params.lines) {
      if (!line.inventoryItemId || !line.warehouseId) continue;
      const key = `${line.inventoryItemId}:${line.warehouseId}`;
      const qty = new Decimal(line.orderedQuantity || '0');
      const existing = grouped.get(key);
      if (existing) {
        existing.totalQty = existing.totalQty.plus(qty);
        existing.lineCount += 1;
      } else {
        grouped.set(key, {
          inventoryItemId: line.inventoryItemId,
          warehouseId: line.warehouseId,
          totalQty: qty,
          lineCount: 1,
        });
      }
    }

    if (grouped.size === 0) {
      return { isAllValid: true, results: [], blockedViolations: [] };
    }

    const itemIds = Array.from(
      new Set(Array.from(grouped.values()).map((g) => BigInt(g.inventoryItemId)))
    );
    const warehouseIds = Array.from(
      new Set(Array.from(grouped.values()).map((g) => BigInt(g.warehouseId)))
    );

    const [balanceRows, invItems, warehouses] = await Promise.all([
      db.stockBalance.findMany({
        where: {
          companyId,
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
      }),
      db.inventoryItem.findMany({
        where: { companyId, id: { in: itemIds } },
        include: {
          stockUom: true,
          productVariant: { include: { product: true } },
        },
      }),
      db.warehouse.findMany({
        where: { id: { in: warehouseIds }, branch: { companyId } },
        select: { id: true, name: true, allowNegativeStock: true },
      }),
    ]);

    const balanceMap = aggregateStockBalanceRows(balanceRows);
    const invMap = new Map(invItems.map((i) => [i.id.toString(), i]));
    const whMap = new Map(warehouses.map((w) => [w.id.toString(), w]));

    const allowPolicyBackorder =
      params.effectivePolicy.allowBackorders ||
      params.effectivePolicy.insufficientStockPolicy === 'BACKORDER_REMAINDER';

    const results: LineStockValidationResult[] = [];
    const blockedViolations: LineStockValidationResult[] = [];

    for (const [key, entry] of grouped.entries()) {
      const inv = invMap.get(entry.inventoryItemId);
      const wh = whMap.get(entry.warehouseId);
      const agg = balanceMap.get(key);

      const product = inv?.productVariant?.product;
      const variant = inv?.productVariant;
      const productType = product?.productType ?? 'STOCKABLE';
      const isStockTracked = isProductStockTracked(productType);
      const itemName =
        product && variant && variant.variantName !== 'Default Variant'
          ? `${product.name} - ${variant.variantName}`
          : product?.name || inv?.inventoryCode || `#${entry.inventoryItemId}`;
      const sku = variant?.sku || inv?.inventoryCode || entry.inventoryItemId;
      const uomCode = inv?.stockUom?.code || 'UNIT';
      const warehouseName = wh?.name || `#${entry.warehouseId}`;
      const allowNegativeStock = Boolean(wh?.allowNegativeStock);

      const onHand = agg?.onHand ?? new Decimal(0);
      const reserved = agg?.reserved ?? new Decimal(0);
      const available = agg?.available ?? new Decimal(0);

      if (!isStockTracked) {
        results.push({
          inventoryItemId: entry.inventoryItemId,
          sku,
          itemName,
          uomCode,
          warehouseId: entry.warehouseId,
          warehouseName,
          isStockTracked: false,
          requestedQuantity: entry.totalQty.toFixed(4),
          quantityOnHand: onHand.toFixed(4),
          quantityReserved: reserved.toFixed(4),
          quantityAvailable: available.toFixed(4),
          shortageQuantity: '0.0000',
          allowNegativeStock,
          allowBackorders: allowPolicyBackorder,
          canProceed: true,
          status: 'NOT_TRACKED',
          lineCount: entry.lineCount,
        });
        continue;
      }

      const shortage = Decimal.max(0, entry.totalQty.minus(available));
      const allowOverride = allowNegativeStock || allowPolicyBackorder;
      const canProceed = shortage.lte(0) || allowOverride;

      let status: StockAvailabilityStatus = 'AVAILABLE';
      if (shortage.gt(0)) {
        if (available.lte(0)) {
          status = allowOverride ? 'OUT_OF_STOCK_BACKORDER_ALLOWED' : 'OUT_OF_STOCK_BLOCKED';
        } else {
          status = allowOverride ? 'INSUFFICIENT_BACKORDER_ALLOWED' : 'INSUFFICIENT_BLOCKED';
        }
      }

      const result: LineStockValidationResult = {
        inventoryItemId: entry.inventoryItemId,
        sku,
        itemName,
        uomCode,
        warehouseId: entry.warehouseId,
        warehouseName,
        isStockTracked: true,
        requestedQuantity: entry.totalQty.toFixed(4),
        quantityOnHand: onHand.toFixed(4),
        quantityReserved: reserved.toFixed(4),
        quantityAvailable: available.toFixed(4),
        shortageQuantity: shortage.toFixed(4),
        allowNegativeStock,
        allowBackorders: allowPolicyBackorder,
        canProceed,
        status,
        lineCount: entry.lineCount,
      };

      results.push(result);
      if (!canProceed) {
        blockedViolations.push(result);
      }
    }

    return {
      isAllValid: blockedViolations.length === 0,
      results,
      blockedViolations,
    };
  }
}

export const salesStockAvailabilityService = new SalesStockAvailabilityService();

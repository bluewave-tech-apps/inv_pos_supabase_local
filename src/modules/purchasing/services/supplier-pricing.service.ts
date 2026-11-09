/**
 * Supplier Pricing & Catalog Lookup Service
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/supplier-pricing.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type {
  SupplierProductPricingDTO,
  PriceVarianceDTO,
  PriceVarianceFilter,
} from '../types/purchasing.types';

export class SupplierPricingService {
  /**
   * Look up active contracted supplier price for product/variant/UOM
   */
  async getContractedPrice(params: {
    supplierId: string;
    productId: string;
    variantId?: string | null;
    uomId: string;
  }): Promise<SupplierProductPricingDTO | null> {
    const supplierIdBigInt = BigInt(params.supplierId);
    const productIdBigInt = BigInt(params.productId);
    const variantIdBigInt = params.variantId ? BigInt(params.variantId) : null;
    const uomIdBigInt = BigInt(params.uomId);
    const now = new Date();

    const pricing = await prisma.supplierProductPricing.findFirst({
      where: {
        supplierId: supplierIdBigInt,
        productId: productIdBigInt,
        variantId: variantIdBigInt,
        uomId: uomIdBigInt,
        isActive: true,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
      orderBy: { effectiveFrom: 'desc' },
    });

    if (!pricing) {
      return null;
    }

    return {
      id: pricing.id.toString(),
      supplierId: pricing.supplierId.toString(),
      productId: pricing.productId.toString(),
      variantId: pricing.variantId ? pricing.variantId.toString() : null,
      uomId: pricing.uomId.toString(),
      unitPrice: new Decimal(pricing.unitPrice.toString()).toFixed(4),
      currencyId: pricing.currencyId ? pricing.currencyId.toString() : null,
      minOrderQuantity: new Decimal(pricing.minOrderQuantity.toString()).toFixed(4),
      leadTimeDays: pricing.leadTimeDays,
      effectiveFrom: pricing.effectiveFrom.toISOString(),
      effectiveTo: pricing.effectiveTo ? pricing.effectiveTo.toISOString() : null,
      isActive: pricing.isActive,
    };
  }

  /**
   * Record purchase price variance when delivery slip price differs from PO price (US6)
   */
  async recordPriceVariance(params: {
    companyId: string;
    supplierId: string;
    productId: string;
    variantId?: string | null;
    purchaseOrderLineId: string;
    purchaseReceiptLineId: string;
    poPriceBase: string;
    actualPriceBase: string;
    receivedBaseQuantity: string;
    employeeId?: string | null;
  }): Promise<PriceVarianceDTO> {
    const poPrice = new Decimal(params.poPriceBase);
    const actualPrice = new Decimal(params.actualPriceBase);
    const receivedQty = new Decimal(params.receivedBaseQuantity);

    const varianceUnit = actualPrice.minus(poPrice);
    const varianceTotal = varianceUnit.times(receivedQty);
    const variancePercent = poPrice.isZero()
      ? new Decimal(0)
      : varianceUnit.dividedBy(poPrice).times(100);

    const created = await prisma.purchasePriceVariance.create({
      data: {
        companyId: BigInt(params.companyId),
        supplierId: BigInt(params.supplierId),
        productId: BigInt(params.productId),
        variantId: params.variantId ? BigInt(params.variantId) : null,
        purchaseOrderLineId: BigInt(params.purchaseOrderLineId),
        purchaseReceiptLineId: BigInt(params.purchaseReceiptLineId),
        poPriceBase: poPrice,
        actualPriceBase: actualPrice,
        varianceUnitAmount: varianceUnit,
        varianceTotalAmount: varianceTotal,
        variancePercent: variancePercent,
        recordedByEmployeeId: params.employeeId ? BigInt(params.employeeId) : null,
      },
      include: {
        supplier: true,
        product: true,
        variant: true,
        poLine: { include: { purchaseOrder: true } },
        receiptLine: { include: { purchaseReceipt: true } },
        recordedByEmployee: true,
      },
    });

    return {
      id: created.id.toString(),
      receiptNumber: created.receiptLine.purchaseReceipt.receiptNumber,
      poNumber: created.poLine.purchaseOrder.poNumber,
      supplierId: created.supplierId.toString(),
      supplierName: created.supplier.name,
      productId: created.productId.toString(),
      productName: created.product.name,
      sku: created.variant?.sku || created.product.primarySku,
      variantName: created.variant?.variantName ?? null,
      poPriceBase: new Decimal(created.poPriceBase.toString()).toFixed(4),
      actualPriceBase: new Decimal(created.actualPriceBase.toString()).toFixed(4),
      varianceUnitAmount: new Decimal(created.varianceUnitAmount.toString()).toFixed(4),
      varianceTotalAmount: new Decimal(created.varianceTotalAmount.toString()).toFixed(4),
      variancePercent: new Decimal(created.variancePercent.toString()).toFixed(2),
      receivedDate: created.receiptLine.purchaseReceipt.receivedDate.toISOString().split('T')[0],
      recordedByName: created.recordedByEmployee
        ? `${created.recordedByEmployee.firstName} ${created.recordedByEmployee.lastName}`
        : null,
    };
  }

  /**
   * Query price variance report list with filtering (US6)
   */
  async getPriceVariances(filter: PriceVarianceFilter): Promise<{
    items: PriceVarianceDTO[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const where: any = {};
    if (filter.companyId) where.companyId = BigInt(filter.companyId);
    if (filter.supplierId) where.supplierId = BigInt(filter.supplierId);
    if (filter.productId) where.productId = BigInt(filter.productId);
    if (filter.startDate || filter.endDate) {
      where.recordedAt = {};
      if (filter.startDate) where.recordedAt.gte = new Date(filter.startDate);
      if (filter.endDate) where.recordedAt.lte = new Date(filter.endDate);
    }

    const page = filter.page || 1;
    const pageSize = filter.pageSize || 20;

    const [total, rows] = await Promise.all([
      prisma.purchasePriceVariance.count({ where }),
      prisma.purchasePriceVariance.findMany({
        where,
        include: {
          supplier: true,
          product: true,
          variant: true,
          poLine: { include: { purchaseOrder: true } },
          receiptLine: { include: { purchaseReceipt: true } },
          recordedByEmployee: true,
        },
        orderBy: { recordedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const items: PriceVarianceDTO[] = rows.map((v) => ({
      id: v.id.toString(),
      receiptNumber: v.receiptLine.purchaseReceipt.receiptNumber,
      poNumber: v.poLine.purchaseOrder.poNumber,
      supplierId: v.supplierId.toString(),
      supplierName: v.supplier.name,
      productId: v.productId.toString(),
      productName: v.product.name,
      sku: v.variant?.sku || v.product.primarySku,
      variantName: v.variant?.variantName ?? null,
      poPriceBase: new Decimal(v.poPriceBase.toString()).toFixed(4),
      actualPriceBase: new Decimal(v.actualPriceBase.toString()).toFixed(4),
      varianceUnitAmount: new Decimal(v.varianceUnitAmount.toString()).toFixed(4),
      varianceTotalAmount: new Decimal(v.varianceTotalAmount.toString()).toFixed(4),
      variancePercent: new Decimal(v.variancePercent.toString()).toFixed(2),
      receivedDate: v.receiptLine.purchaseReceipt.receivedDate.toISOString().split('T')[0],
      recordedByName: v.recordedByEmployee
        ? `${v.recordedByEmployee.firstName} ${v.recordedByEmployee.lastName}`
        : null,
    }));

    return { items, total, page, pageSize };
  }
}


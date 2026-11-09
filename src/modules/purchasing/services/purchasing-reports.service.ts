/**
 * Purchasing Analytics & Operational Reporting Service
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/services/purchasing-reports.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';

export interface PurchasingDashboardKPIs {
  activeOrdersCount: number;
  totalCommittedAmount: string;
  receiptsTodayCount: number;
  receiptsTodayUnits: string;
  pendingInspectionsCount: number;
  onTimeDeliveryRate: string;
  overallDamageRate: string;
}

export interface SupplierScorecardDTO {
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  totalOrders: number;
  totalReceipts: number;
  onTimeRate: string;
  damageRate: string;
  totalNetVariance: string;
}

export interface DamagedGoodsItemDTO {
  productId: string;
  productName: string;
  sku: string;
  damagedStockQuantity: string;
  damagedRejectedQuantity: string;
  rejectedQuantity: string;
  quarantineQuantity: string;
  totalDefectiveQuantity: string;
}

export class PurchasingReportsService {
  /**
   * Pure calculation of on-time delivery rate percentage
   */
  static calculateOnTimeRate(onTimeCount: number, totalCount: number): Decimal {
    if (totalCount === 0) return new Decimal(100);
    return new Decimal(onTimeCount).dividedBy(totalCount).times(100);
  }

  /**
   * Pure calculation of damage/defect rate percentage
   */
  static calculateDamageRate(defectiveUnits: Decimal, totalUnits: Decimal): Decimal {
    if (totalUnits.isZero()) return new Decimal(0);
    return defectiveUnits.dividedBy(totalUnits).times(100);
  }

  /**
   * Fetch aggregated Purchasing KPIs for the executive dashboard
   */
  async getDashboardKPIs(companyId: string, branchId?: string): Promise<PurchasingDashboardKPIs> {
    const compId = BigInt(companyId);
    const branchWhere = branchId ? { branchId: BigInt(branchId) } : {};

    // 1. Active Purchase Orders
    const activeOrders = await prisma.purchaseOrder.findMany({
      where: {
        companyId: compId,
        ...branchWhere,
        status: { in: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED'] },
      },
      select: { grandTotal: true },
    });

    const activeOrdersCount = activeOrders.length;
    const totalCommitted = activeOrders.reduce(
      (sum, po) => sum.plus(po.grandTotal.toString()),
      new Decimal(0)
    );

    // 2. Receipts Today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const receiptsToday = await prisma.purchaseReceipt.findMany({
      where: {
        companyId: compId,
        ...branchWhere,
        receivedDate: { gte: today },
      },
      include: {
        lines: { select: { receivedBaseQuantity: true } },
      },
    });

    const receiptsTodayCount = receiptsToday.length;
    let receiptsTodayUnits = new Decimal(0);
    for (const r of receiptsToday) {
      for (const l of r.lines) {
        receiptsTodayUnits = receiptsTodayUnits.plus(l.receivedBaseQuantity.toString());
      }
    }

    // 3. Pending Quality Inspections count
    const pendingInspectionsCount = await prisma.purchaseReceiptLine.count({
      where: {
        purchaseReceipt: { companyId: compId, status: 'DRAFT', ...branchWhere },
        inspectionStatus: 'PENDING',
      },
    });

    // 4. On-Time Delivery Rate
    const allDeliveredReceipts = await prisma.purchaseReceipt.findMany({
      where: {
        companyId: compId,
        ...branchWhere,
        status: { in: ['POSTED', 'REVERSED'] },
      },
      include: {
        purchaseOrder: { select: { expectedDeliveryDate: true } },
      },
    });

    let onTimeCount = 0;
    for (const r of allDeliveredReceipts) {
      const expDate = r.purchaseOrder.expectedDeliveryDate;
      if (!expDate || r.receivedDate <= expDate) {
        onTimeCount++;
      }
    }
    const onTimeDeliveryRate = PurchasingReportsService.calculateOnTimeRate(
      onTimeCount,
      allDeliveredReceipts.length
    );

    // 5. Overall Defect / Damage Rate across all received lines
    const allReceiptLines = await prisma.purchaseReceiptLine.findMany({
      where: {
        purchaseReceipt: { companyId: compId, ...branchWhere },
      },
      select: {
        receivedBaseQuantity: true,
        damagedStockBaseQuantity: true,
        damagedRejectedBaseQuantity: true,
        rejectedBaseQuantity: true,
      },
    });

    let totalReceived = new Decimal(0);
    let totalDefective = new Decimal(0);
    for (const l of allReceiptLines) {
      totalReceived = totalReceived.plus(l.receivedBaseQuantity.toString());
      totalDefective = totalDefective
        .plus(l.damagedStockBaseQuantity.toString())
        .plus(l.damagedRejectedBaseQuantity.toString())
        .plus(l.rejectedBaseQuantity.toString());
    }

    const overallDamageRate = PurchasingReportsService.calculateDamageRate(
      totalDefective,
      totalReceived
    );

    return {
      activeOrdersCount,
      totalCommittedAmount: totalCommitted.toFixed(2),
      receiptsTodayCount,
      receiptsTodayUnits: receiptsTodayUnits.toFixed(4),
      pendingInspectionsCount,
      onTimeDeliveryRate: onTimeDeliveryRate.toFixed(2),
      overallDamageRate: overallDamageRate.toFixed(2),
    };
  }

  /**
   * Fetch Supplier Performance Scorecards
   */
  async getSupplierScorecards(companyId: string): Promise<SupplierScorecardDTO[]> {
    const compId = BigInt(companyId);

    const suppliers = await prisma.supplier.findMany({
      where: { companyId: compId },
      include: {
        purchaseOrders: {
          select: { id: true, expectedDeliveryDate: true },
        },
        purchaseReceipts: {
          include: {
            lines: {
              select: {
                receivedBaseQuantity: true,
                damagedStockBaseQuantity: true,
                damagedRejectedBaseQuantity: true,
                rejectedBaseQuantity: true,
              },
            },
            purchaseOrder: { select: { expectedDeliveryDate: true } },
          },
        },
        priceVariances: {
          select: { varianceTotalAmount: true },
        },
      },
      take: 50,
    });

    return suppliers.map((sup) => {
      // On-time rate
      let onTimeCount = 0;
      for (const r of sup.purchaseReceipts) {
        const exp = r.purchaseOrder?.expectedDeliveryDate;
        if (!exp || r.receivedDate <= exp) {
          onTimeCount++;
        }
      }
      const onTimeRate = PurchasingReportsService.calculateOnTimeRate(
        onTimeCount,
        sup.purchaseReceipts.length
      );

      // Damage rate
      let totalReceived = new Decimal(0);
      let totalDefects = new Decimal(0);
      for (const r of sup.purchaseReceipts) {
        for (const l of r.lines) {
          totalReceived = totalReceived.plus(l.receivedBaseQuantity.toString());
          totalDefects = totalDefects
            .plus(l.damagedStockBaseQuantity.toString())
            .plus(l.damagedRejectedBaseQuantity.toString())
            .plus(l.rejectedBaseQuantity.toString());
        }
      }
      const damageRate = PurchasingReportsService.calculateDamageRate(totalDefects, totalReceived);

      // Net variance
      const netVariance = sup.priceVariances.reduce(
        (sum, v) => sum.plus(v.varianceTotalAmount.toString()),
        new Decimal(0)
      );

      return {
        supplierId: sup.id.toString(),
        supplierName: sup.name,
        supplierCode: sup.code,
        totalOrders: sup.purchaseOrders.length,
        totalReceipts: sup.purchaseReceipts.length,
        onTimeRate: onTimeRate.toFixed(2),
        damageRate: damageRate.toFixed(2),
        totalNetVariance: netVariance.toFixed(2),
      };
    });
  }

  /**
   * Fetch Damaged and Rejected Goods Breakdown
   */
  async getDamagedGoodsBreakdown(companyId: string): Promise<DamagedGoodsItemDTO[]> {
    const compId = BigInt(companyId);

    const lines = await prisma.purchaseReceiptLine.findMany({
      where: {
        purchaseReceipt: { companyId: compId },
        OR: [
          { damagedStockBaseQuantity: { gt: 0 } },
          { damagedRejectedBaseQuantity: { gt: 0 } },
          { rejectedBaseQuantity: { gt: 0 } },
          { quarantineBaseQuantity: { gt: 0 } },
        ],
      },
      include: {
        product: true,
      },
      take: 100,
    });

    // Group by product
    const productMap = new Map<string, DamagedGoodsItemDTO>();

    for (const l of lines) {
      const pid = l.productId.toString();
      const existing = productMap.get(pid) || {
        productId: pid,
        productName: l.product.name,
        sku: l.product.primarySku,
        damagedStockQuantity: '0.0000',
        damagedRejectedQuantity: '0.0000',
        rejectedQuantity: '0.0000',
        quarantineQuantity: '0.0000',
        totalDefectiveQuantity: '0.0000',
      };

      const ds = new Decimal(existing.damagedStockQuantity).plus(l.damagedStockBaseQuantity.toString());
      const dr = new Decimal(existing.damagedRejectedQuantity).plus(l.damagedRejectedBaseQuantity.toString());
      const r = new Decimal(existing.rejectedQuantity).plus(l.rejectedBaseQuantity.toString());
      const q = new Decimal(existing.quarantineQuantity).plus(l.quarantineBaseQuantity.toString());
      const total = ds.plus(dr).plus(r).plus(q);

      existing.damagedStockQuantity = ds.toFixed(4);
      existing.damagedRejectedQuantity = dr.toFixed(4);
      existing.rejectedQuantity = r.toFixed(4);
      existing.quarantineQuantity = q.toFixed(4);
      existing.totalDefectiveQuantity = total.toFixed(4);

      productMap.set(pid, existing);
    }

    return Array.from(productMap.values());
  }
}

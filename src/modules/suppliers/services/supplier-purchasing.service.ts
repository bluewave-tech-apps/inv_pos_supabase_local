/**
 * Supplier Purchasing & Goods Receipt Integration Service
 * Feature: 009-supplier-management (US9: T058)
 * Scoped queries for POs and receipts without direct inventory ledger manipulation.
 * @module modules/suppliers/services/supplier-purchasing.service
 */

import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';

export interface SupplierPurchaseOrderDTO {
  id: string;
  poNumber: string;
  status: string;
  orderDate: string;
  expectedDeliveryDate: string | null;
  grandTotal: string;
  linesCount: number;
  branchName: string;
  warehouseName: string;
  createdAt: string;
}

export interface SupplierGoodsReceiptDTO {
  id: string;
  receiptNumber: string;
  poNumber: string;
  status: string;
  deliveryNoteNumber: string | null;
  receivedDate: string;
  linesCount: number;
  warehouseName: string;
  createdAt: string;
}

export interface SupplierPurchasingMetricsDTO {
  totalOrdersCount: number;
  totalSpendAmount: string;
  openOrdersCount: number;
  completedReceiptsCount: number;
}

export class SupplierPurchasingService {
  /**
   * Get purchase orders for a supplier
   */
  async getSupplierPurchaseOrders(
    supplierId: bigint,
    companyId: bigint,
    options?: { branchId?: bigint; warehouseId?: bigint; status?: string; limit?: number }
  ): Promise<SupplierPurchaseOrderDTO[]> {
    const orders = await prisma.purchaseOrder.findMany({
      where: {
        supplierId,
        companyId,
        ...(options?.branchId ? { branchId: options.branchId } : {}),
        ...(options?.warehouseId ? { warehouseId: options.warehouseId } : {}),
        ...(options?.status ? { status: options.status as any } : {}),
      },
      include: {
        branch: true,
        warehouse: true,
        lines: { select: { id: true } },
      },
      orderBy: { orderDate: 'desc' },
      take: options?.limit || 50,
    });

    return orders.map((po) => ({
      id: po.id.toString(),
      poNumber: po.poNumber,
      status: po.status,
      orderDate: po.orderDate.toISOString().split('T')[0],
      expectedDeliveryDate: po.expectedDeliveryDate
        ? po.expectedDeliveryDate.toISOString().split('T')[0]
        : null,
      grandTotal: po.grandTotal.toString(),
      linesCount: po.lines.length,
      branchName: po.branch.name,
      warehouseName: po.warehouse.name,
      createdAt: po.createdAt.toISOString(),
    }));
  }

  /**
   * Get dock goods receipts for a supplier
   */
  async getSupplierGoodsReceipts(
    supplierId: bigint,
    companyId: bigint,
    options?: { limit?: number }
  ): Promise<SupplierGoodsReceiptDTO[]> {
    const receipts = await prisma.purchaseReceipt.findMany({
      where: {
        supplierId,
        companyId,
      },
      include: {
        purchaseOrder: { select: { poNumber: true } },
        warehouse: { select: { name: true } },
        lines: { select: { id: true } },
      },
      orderBy: { receivedDate: 'desc' },
      take: options?.limit || 50,
    });

    return receipts.map((r) => ({
      id: r.id.toString(),
      receiptNumber: r.receiptNumber,
      poNumber: r.purchaseOrder.poNumber,
      status: r.status,
      deliveryNoteNumber: r.deliveryNoteNumber,
      receivedDate: r.receivedDate.toISOString().split('T')[0],
      linesCount: r.lines.length,
      warehouseName: r.warehouse.name,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Calculate aggregated purchasing metrics for a supplier
   */
  async getSupplierPurchasingMetrics(
    supplierId: bigint,
    companyId: bigint
  ): Promise<SupplierPurchasingMetricsDTO> {
    const orders = await prisma.purchaseOrder.findMany({
      where: { supplierId, companyId },
      select: {
        status: true,
        grandTotal: true,
      },
    });

    let totalSpend = new Decimal(0);
    let openCount = 0;
    let activeOrdersCount = 0;

    for (const po of orders) {
      if (po.status !== 'DRAFT' && po.status !== 'CANCELLED' && po.status !== 'REJECTED') {
        totalSpend = totalSpend.plus(po.grandTotal.toString());
        activeOrdersCount++;
      }
      if (['PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
        openCount++;
      }
    }

    const receiptsCount = await prisma.purchaseReceipt.count({
      where: {
        supplierId,
        companyId,
        status: 'POSTED',
      },
    });

    return {
      totalOrdersCount: activeOrdersCount,
      totalSpendAmount: totalSpend.toFixed(4),
      openOrdersCount: openCount,
      completedReceiptsCount: receiptsCount,
    };
  }
}


/**
 * Unified Enterprise Transactions Query & Document Lineage Service
 * Feature: 010-transactions-management (US10: T069)
 */

import { prisma } from '@/lib/db/prisma';
import { formatDecimal4 } from '../utils/currency-math';
import type { DocumentLineageNode } from '../types/transactions.types';

export interface UnifiedTransactionItem {
  uid: string;
  documentId: string;
  documentNumber: string;
  documentType: string;
  category: 'SALES' | 'RETURN' | 'PURCHASING' | 'FINANCIAL' | 'INVENTORY' | 'TRANSFER';
  status: string;
  amount: string | null;
  counterpartyName: string | null;
  branchId: string | null;
  warehouseId: string | null;
  createdAt: string;
}

export class TransactionsQueryService {
  /**
   * Query unified transactions across Sales Invoices, Sales Returns, Purchase Returns,
   * Payments, and Inventory Transactions with multi-criteria filtering.
   */
  async queryUnifiedTransactions(params: {
    companyId: string;
    branchId?: string;
    category?: 'SALES' | 'RETURN' | 'PURCHASING' | 'FINANCIAL' | 'INVENTORY' | 'TRANSFER';
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<UnifiedTransactionItem[]> {
    const companyId = BigInt(params.companyId);
    const branchFilter = params.branchId ? BigInt(params.branchId) : undefined;
    const takeLimit = params.limit || 50;
    const results: UnifiedTransactionItem[] = [];

    const includeSales = !params.category || params.category === 'SALES';
    const includeReturns = !params.category || params.category === 'RETURN';
    const includePurchasing = !params.category || params.category === 'PURCHASING';
    const includeFinancial = !params.category || params.category === 'FINANCIAL';
    const includeInventory =
      !params.category || params.category === 'INVENTORY' || params.category === 'TRANSFER';

    if (includeSales) {
      const invoices = await prisma.salesInvoice.findMany({
        where: {
          companyId,
          ...(branchFilter ? { branchId: branchFilter } : {}),
          ...(params.status ? { status: params.status as any } : {}),
          ...(params.search
            ? { invoiceNumber: { contains: params.search, mode: 'insensitive' } }
            : {}),
        },
        include: { customer: true },
        orderBy: { createdAt: 'desc' },
        take: takeLimit,
      });

      for (const inv of invoices) {
        results.push({
          uid: `SALES_INVOICE:${inv.id.toString()}`,
          documentId: inv.id.toString(),
          documentNumber: inv.invoiceNumber,
          documentType: inv.posSessionId ? 'POS_INVOICE' : 'SALES_INVOICE',
          category: 'SALES',
          status: inv.status,
          amount: formatDecimal4(inv.grandTotal.toString()),
          counterpartyName: inv.customer?.name || 'Walk-In Customer',
          branchId: inv.branchId.toString(),
          warehouseId: inv.warehouseId.toString(),
          createdAt: inv.createdAt.toISOString(),
        });
      }
    }

    if (includeReturns) {
      const salesReturns = await prisma.salesReturn.findMany({
        where: {
          companyId,
          ...(branchFilter ? { branchId: branchFilter } : {}),
          ...(params.status ? { status: params.status as any } : {}),
          ...(params.search
            ? { returnNumber: { contains: params.search, mode: 'insensitive' } }
            : {}),
        },
        include: { customer: true },
        orderBy: { createdAt: 'desc' },
        take: takeLimit,
      });

      for (const sr of salesReturns) {
        results.push({
          uid: `SALES_RETURN:${sr.id.toString()}`,
          documentId: sr.id.toString(),
          documentNumber: sr.returnNumber,
          documentType: 'SALES_RETURN',
          category: 'RETURN',
          status: sr.status,
          amount: formatDecimal4(sr.totalRefundAmount.toString()),
          counterpartyName: sr.customer?.name || 'Walk-In Customer',
          branchId: sr.branchId.toString(),
          warehouseId: null,
          createdAt: sr.createdAt.toISOString(),
        });
      }
    }

    if (includePurchasing) {
      const purchaseReturns = await prisma.purchaseReturn.findMany({
        where: {
          companyId,
          ...(branchFilter ? { branchId: branchFilter } : {}),
          ...(params.status ? { status: params.status as any } : {}),
          ...(params.search
            ? { returnNumber: { contains: params.search, mode: 'insensitive' } }
            : {}),
        },
        include: { supplier: true },
        orderBy: { createdAt: 'desc' },
        take: takeLimit,
      });

      for (const pr of purchaseReturns) {
        results.push({
          uid: `PURCHASE_RETURN:${pr.id.toString()}`,
          documentId: pr.id.toString(),
          documentNumber: pr.returnNumber,
          documentType: 'PURCHASE_RETURN',
          category: 'PURCHASING',
          status: pr.status,
          amount: formatDecimal4(pr.totalCost.toString()),
          counterpartyName: pr.supplier.name,
          branchId: pr.branchId.toString(),
          warehouseId: null,
          createdAt: pr.createdAt.toISOString(),
        });
      }
    }

    if (includeFinancial) {
      const payments = await prisma.paymentTransaction.findMany({
        where: {
          companyId,
          ...(branchFilter ? { branchId: branchFilter } : {}),
          ...(params.status ? { status: params.status as any } : {}),
          ...(params.search
            ? { paymentNumber: { contains: params.search, mode: 'insensitive' } }
            : {}),
        },
        include: { customer: true, supplier: true },
        orderBy: { createdAt: 'desc' },
        take: takeLimit,
      });

      for (const pt of payments) {
        results.push({
          uid: `PAYMENT:${pt.id.toString()}`,
          documentId: pt.id.toString(),
          documentNumber: pt.paymentNumber,
          documentType: pt.paymentType,
          category: 'FINANCIAL',
          status: pt.status,
          amount: formatDecimal4(pt.amount.toString()),
          counterpartyName: pt.customer?.name || pt.supplier?.name || 'Counterparty',
          branchId: pt.branchId.toString(),
          warehouseId: null,
          createdAt: pt.createdAt.toISOString(),
        });
      }
    }

    if (includeInventory) {
      const invTxs = await prisma.inventoryTransaction.findMany({
        where: {
          companyId,
          ...(params.status ? { status: params.status as any } : {}),
          ...(params.search
            ? { transactionNumber: { contains: params.search, mode: 'insensitive' } }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: takeLimit,
      });

      for (const itx of invTxs) {
        const isTransfer =
          itx.transactionType === 'TRANSFER_DISPATCH' ||
          itx.transactionType === 'TRANSFER_RECEIPT';
        if (params.category === 'TRANSFER' && !isTransfer) continue;
        if (params.category === 'INVENTORY' && isTransfer) continue;

        results.push({
          uid: `INVENTORY_TX:${itx.id.toString()}`,
          documentId: itx.id.toString(),
          documentNumber: itx.transactionNumber,
          documentType: itx.transactionType,
          category: isTransfer ? 'TRANSFER' : 'INVENTORY',
          status: itx.status,
          amount: null,
          counterpartyName: itx.referenceId || null,
          branchId: null,
          warehouseId: itx.warehouseId.toString(),
          createdAt: itx.createdAt.toISOString(),
        });
      }
    }

    return results
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, takeLimit);
  }

  /**
   * Build the full chronological Document Lineage Tree for a Sales Invoice
   * Traces: SalesOrder (parent) -> SalesInvoice -> [InventoryTransaction ( & Reversal), Payments, SalesReturns -> Refunds / Exchanges]
   */
  async getSalesInvoiceLineageTree(
    companyId: string,
    salesInvoiceId: string
  ): Promise<DocumentLineageNode> {
    const invoice = await prisma.salesInvoice.findFirstOrThrow({
      where: {
        id: BigInt(salesInvoiceId),
        companyId: BigInt(companyId),
      },
      include: {
        salesOrder: true,
        inventoryTransaction: {
          include: {
            reversalOriginOf: true,
          },
        },
        paymentAllocations: {
          include: {
            paymentTransaction: true,
          },
        },
        returns: {
          include: {
            inventoryTransaction: true,
            refundTransactions: {
              include: {
                paymentTransaction: true,
              },
            },
            exchange: {
              include: {
                replacementInvoice: true,
              },
            },
          },
        },
      },
    });

    const invoiceNode: DocumentLineageNode = {
      documentType: invoice.posSessionId ? 'POS_INVOICE' : 'SALES_INVOICE',
      documentId: invoice.id.toString(),
      documentNumber: invoice.invoiceNumber,
      status: invoice.status,
      amount: formatDecimal4(invoice.grandTotal.toString()),
      timestamp: invoice.createdAt.toISOString(),
      children: [],
    };

    // 1. Inventory Transaction & Reversal child
    if (invoice.inventoryTransaction) {
      const invTx = invoice.inventoryTransaction;
      const invTxNode: DocumentLineageNode = {
        documentType: invTx.transactionType,
        documentId: invTx.id.toString(),
        documentNumber: invTx.transactionNumber,
        status: invTx.status,
        amount: null,
        timestamp: invTx.createdAt.toISOString(),
        children: [],
      };

      if (invTx.reversalOriginOf) {
        invTxNode.children.push({
          documentType: 'INVENTORY_REVERSAL',
          documentId: invTx.reversalOriginOf.id.toString(),
          documentNumber: invTx.reversalOriginOf.transactionNumber,
          status: invTx.reversalOriginOf.status,
          amount: null,
          timestamp: invTx.reversalOriginOf.createdAt.toISOString(),
          children: [],
        });
      }

      invoiceNode.children.push(invTxNode);
    }

    // 2. Payment Allocations
    for (const alloc of invoice.paymentAllocations) {
      const pt = alloc.paymentTransaction;
      invoiceNode.children.push({
        documentType: pt.paymentType,
        documentId: pt.id.toString(),
        documentNumber: pt.paymentNumber,
        status: pt.status,
        amount: formatDecimal4(alloc.allocatedAmount.toString()),
        timestamp: pt.createdAt.toISOString(),
        children: [],
      });
    }

    // 3. Sales Returns -> Refunds & Exchanges
    for (const sr of invoice.returns) {
      const srNode: DocumentLineageNode = {
        documentType: 'SALES_RETURN',
        documentId: sr.id.toString(),
        documentNumber: sr.returnNumber,
        status: sr.status,
        amount: formatDecimal4(sr.totalRefundAmount.toString()),
        timestamp: sr.createdAt.toISOString(),
        children: [],
      };

      if (sr.inventoryTransaction) {
        srNode.children.push({
          documentType: sr.inventoryTransaction.transactionType,
          documentId: sr.inventoryTransaction.id.toString(),
          documentNumber: sr.inventoryTransaction.transactionNumber,
          status: sr.inventoryTransaction.status,
          amount: null,
          timestamp: sr.inventoryTransaction.createdAt.toISOString(),
          children: [],
        });
      }

      for (const rfd of sr.refundTransactions) {
        srNode.children.push({
          documentType: 'REFUND',
          documentId: rfd.id.toString(),
          documentNumber: rfd.paymentTransaction.paymentNumber,
          status: rfd.paymentTransaction.status,
          amount: formatDecimal4(rfd.paymentTransaction.amount.toString()),
          timestamp: rfd.approvedAt.toISOString(),
          children: [],
        });
      }

      if (sr.exchange) {
        const repInv = sr.exchange.replacementInvoice;
        srNode.children.push({
          documentType: 'SALES_EXCHANGE',
          documentId: sr.exchange.id.toString(),
          documentNumber: repInv.invoiceNumber,
          status: repInv.status,
          amount: formatDecimal4(repInv.grandTotal.toString()),
          timestamp: sr.exchange.createdAt.toISOString(),
          children: [],
        });
      }

      invoiceNode.children.push(srNode);
    }

    // If linked to a parent SalesOrder, wrap invoiceNode inside SalesOrder root node
    if (invoice.salesOrder) {
      return {
        documentType: 'SALES_ORDER',
        documentId: invoice.salesOrder.id.toString(),
        documentNumber: invoice.salesOrder.orderNumber,
        status: invoice.salesOrder.status,
        amount: formatDecimal4(invoice.salesOrder.grandTotal.toString()),
        timestamp: invoice.salesOrder.createdAt.toISOString(),
        children: [invoiceNode],
      };
    }

    return invoiceNode;
  }
}

export const transactionsQueryService = new TransactionsQueryService();

/**
 * Customer and Supplier Balance Ledger & Aging Service
 * Feature: 010-transactions-management (US8: T058)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { toDecimal, formatDecimal4 } from '@/modules/transactions/utils/currency-math';

export class BalanceLedgerService {
  /**
   * Compute a Customer's real-time balance from open invoices, active credits, and 4 aging buckets
   * (0-30 days, 31-60 days, 61-90 days, >90 days)
   */
  async getCustomerBalanceSummary(companyId: string, customerId: string, asOfDate?: Date) {
    const compId = BigInt(companyId);
    const custId = BigInt(customerId);
    const referenceDate = asOfDate || new Date();

    const customer = await prisma.customer.findFirstOrThrow({
      where: { id: custId, companyId: compId },
      include: {
        salesInvoices: {
          where: {
            status: 'POSTED',
            paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
          },
        },
        credits: {
          where: { status: 'ACTIVE' },
        },
      },
    });

    let bucket0To30 = new Decimal(0);
    let bucket31To60 = new Decimal(0);
    let bucket61To90 = new Decimal(0);
    let bucketOver90 = new Decimal(0);
    let ledgerDerivedOutstanding = new Decimal(0);

    for (const inv of customer.salesInvoices) {
      const outAmt = toDecimal(inv.outstandingAmount.toString());
      if (outAmt.lessThanOrEqualTo(0)) continue;

      ledgerDerivedOutstanding = ledgerDerivedOutstanding.plus(outAmt);
      const ageDays = Math.floor(
        (referenceDate.getTime() - new Date(inv.invoiceDate).getTime()) / (1000 * 60 * 60 * 24)
      );

      if (ageDays <= 30) {
        bucket0To30 = bucket0To30.plus(outAmt);
      } else if (ageDays <= 60) {
        bucket31To60 = bucket31To60.plus(outAmt);
      } else if (ageDays <= 90) {
        bucket61To90 = bucket61To90.plus(outAmt);
      } else {
        bucketOver90 = bucketOver90.plus(outAmt);
      }
    }

    const activeStoreCredits = customer.credits.reduce(
      (sum, c) => sum.plus(toDecimal(c.remainingAmount.toString())),
      new Decimal(0)
    );

    const netReceivable = Decimal.max(0, ledgerDerivedOutstanding.minus(activeStoreCredits));

    return {
      customerId: customer.id.toString(),
      customerCode: customer.customerCode,
      customerName: customer.name,
      creditLimit: formatDecimal4(customer.creditLimit.toString()),
      currentBalanceColumn: formatDecimal4(customer.currentBalance.toString()),
      ledgerDerivedOutstanding: formatDecimal4(ledgerDerivedOutstanding),
      activeStoreCredits: formatDecimal4(activeStoreCredits),
      netReceivable: formatDecimal4(netReceivable),
      isReconciled: toDecimal(customer.currentBalance.toString()).equals(ledgerDerivedOutstanding),
      aging: {
        current_0_30: formatDecimal4(bucket0To30),
        days_31_60: formatDecimal4(bucket31To60),
        days_61_90: formatDecimal4(bucket61To90),
        days_over_90: formatDecimal4(bucketOver90),
      },
    };
  }

  /**
   * List all Customers with their aging balances for a company
   */
  async listCustomerAgingBalances(companyId: string) {
    const customers = await prisma.customer.findMany({
      where: { companyId: BigInt(companyId), isActive: true },
      orderBy: { name: 'asc' },
      take: 100,
    });

    const results = [];
    for (const c of customers) {
      results.push(await this.getCustomerBalanceSummary(companyId, c.id.toString()));
    }
    return results;
  }

  /**
   * Compute a Supplier's real-time payable balance from posted receipts, purchase returns, and payments
   */
  async getSupplierBalanceSummary(companyId: string, supplierId: string) {
    const compId = BigInt(companyId);
    const supId = BigInt(supplierId);

    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supId, companyId: compId },
      include: {
        purchaseReceipts: {
          where: { status: 'POSTED' },
          include: { lines: true },
        },
        purchaseReturns: {
          where: { status: 'POSTED' },
        },
        paymentTransactions: {
          where: {
            status: 'COMPLETED',
            paymentType: 'SUPPLIER_PAYMENT',
          },
        },
      },
    });

    let totalGoodsReceivedValue = new Decimal(0);
    for (const rec of supplier.purchaseReceipts) {
      for (const line of rec.lines) {
        const acceptedQty = toDecimal(line.acceptedBaseQuantity.toString());
        const unitPrice = toDecimal(line.actualSupplierPriceBase.toString());
        totalGoodsReceivedValue = totalGoodsReceivedValue.plus(acceptedQty.times(unitPrice));
      }
    }

    const totalPurchaseReturnsValue = supplier.purchaseReturns.reduce(
      (sum, pr) => sum.plus(toDecimal(pr.totalCost.toString())),
      new Decimal(0)
    );

    const totalPaymentsMade = supplier.paymentTransactions.reduce(
      (sum, pt) => sum.plus(toDecimal(pt.amount.toString())),
      new Decimal(0)
    );

    const netPayableBalance = Decimal.max(
      0,
      totalGoodsReceivedValue.minus(totalPurchaseReturnsValue).minus(totalPaymentsMade)
    );

    return {
      supplierId: supplier.id.toString(),
      supplierCode: supplier.code,
      supplierName: supplier.name,
      totalGoodsReceivedValue: formatDecimal4(totalGoodsReceivedValue),
      totalPurchaseReturnsValue: formatDecimal4(totalPurchaseReturnsValue),
      totalPaymentsMade: formatDecimal4(totalPaymentsMade),
      netPayableBalance: formatDecimal4(netPayableBalance),
    };
  }
}

export const balanceLedgerService = new BalanceLedgerService();


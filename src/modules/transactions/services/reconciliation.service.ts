/**
 * Automated Inventory Ledger & Financial Payment Reconciliation Service
 * Feature: 010-transactions-management (US11: T075)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { transactionAuditService } from './transaction-audit.service';
import { toDecimal, formatDecimal4 } from '../utils/currency-math';

export class ReconciliationService {
  /**
   * Run automated Inventory Ledger vs Live StockBalance reconciliation for a warehouse.
   * Verifies that SUM(quantity_in - quantity_out) in inventory_ledger_entries equals
   * live stock_balances.quantity_on_hand for every item/location/batch/status dimension.
   */
  async runInventoryLedgerReconciliation(params: {
    companyId: string;
    warehouseId: string;
    executedByEmployeeId?: string;
  }) {
    const companyId = BigInt(params.companyId);
    const warehouseId = BigInt(params.warehouseId);
    const actorId = params.executedByEmployeeId ? BigInt(params.executedByEmployeeId) : null;

    return await prisma.$transaction(async (tx) => {
      const balances = await tx.stockBalance.findMany({
        where: { companyId, warehouseId },
      });

      const ledgerEntries = await tx.inventoryLedgerEntry.findMany({
        where: { companyId, warehouseId },
      });

      // Group ledger entries by dimension key
      const ledgerSums = new Map<string, Decimal>();
      for (const entry of ledgerEntries) {
        const key = `${entry.inventoryItemId.toString()}_${entry.locationId?.toString() ?? 'NULL'}_${entry.batchId?.toString() ?? 'NULL'}_${entry.stockStatus}`;
        const prev = ledgerSums.get(key) || new Decimal(0);
        const net = toDecimal(entry.quantityIn.toString()).minus(
          toDecimal(entry.quantityOut.toString())
        );
        ledgerSums.set(key, prev.plus(net));
      }

      const reconLines: Array<{
        inventoryItemId: bigint;
        locationId: bigint | null;
        batchId: bigint | null;
        stockStatus: any;
        balanceOnHand: Prisma.Decimal;
        ledgerCalculatedOnHand: Prisma.Decimal;
        varianceQuantity: Prisma.Decimal;
        isResolved: boolean;
        notes: string | null;
      }> = [];

      const discrepancies: Array<{
        inventoryItemId: string;
        stockStatus: string;
        balanceOnHand: string;
        ledgerCalculatedOnHand: string;
        varianceQuantity: string;
      }> = [];

      for (const bal of balances) {
        const key = `${bal.inventoryItemId.toString()}_${bal.locationId?.toString() ?? 'NULL'}_${bal.batchId?.toString() ?? 'NULL'}_${bal.stockStatus}`;
        const ledgerCalc = ledgerSums.get(key) || new Decimal(0);
        const balOnHand = toDecimal(bal.quantityOnHand.toString());
        const variance = balOnHand.minus(ledgerCalc);
        const hasDrift = !variance.isZero();

        reconLines.push({
          inventoryItemId: bal.inventoryItemId,
          locationId: bal.locationId,
          batchId: bal.batchId,
          stockStatus: bal.stockStatus,
          balanceOnHand: new Prisma.Decimal(formatDecimal4(balOnHand)),
          ledgerCalculatedOnHand: new Prisma.Decimal(formatDecimal4(ledgerCalc)),
          varianceQuantity: new Prisma.Decimal(formatDecimal4(variance)),
          isResolved: !hasDrift,
          notes: hasDrift
            ? `Drift detected: balance=${formatDecimal4(balOnHand)}, ledger=${formatDecimal4(ledgerCalc)}`
            : 'Balanced',
        });

        if (hasDrift) {
          discrepancies.push({
            inventoryItemId: bal.inventoryItemId.toString(),
            stockStatus: bal.stockStatus,
            balanceOnHand: formatDecimal4(balOnHand),
            ledgerCalculatedOnHand: formatDecimal4(ledgerCalc),
            varianceQuantity: formatDecimal4(variance),
          });
        }
      }

      const reconStatus =
        discrepancies.length > 0 ? 'DISCREPANCY_DETECTED' : 'BALANCED';
      const reconNumber = `RECON-W${warehouseId.toString()}-${Date.now().toString().slice(-6)}`;

      const createdRecon = await tx.stockReconciliation.create({
        data: {
          companyId,
          reconciliationNumber: reconNumber,
          warehouseId,
          status: reconStatus,
          totalItemsChecked: reconLines.length,
          discrepantItemsCount: discrepancies.length,
          executedByEmployeeId: actorId,
          notes: `Automated Ledger vs StockBalance Reconciliation (${reconStatus})`,
          lines: {
            create: reconLines,
          },
        },
        include: {
          lines: true,
        },
      });

      if (discrepancies.length > 0) {
        await transactionAuditService.logEvent(
          {
            actorEmployeeId: actorId,
            eventType: 'INVENTORY_RECONCILIATION_DISCREPANCY_DETECTED',
            targetEntityType: 'StockReconciliation',
            targetEntityId: createdRecon.id.toString(),
            newValues: {
              reconciliationNumber: reconNumber,
              warehouseId: warehouseId.toString(),
              discrepantItemsCount: discrepancies.length,
              discrepancies,
            },
          },
          tx
        );
      }

      return {
        reconciliationId: createdRecon.id.toString(),
        reconciliationNumber: createdRecon.reconciliationNumber,
        warehouseId: createdRecon.warehouseId.toString(),
        status: createdRecon.status,
        isBalanced: discrepancies.length === 0,
        totalItemsChecked: createdRecon.totalItemsChecked,
        discrepantItemsCount: createdRecon.discrepantItemsCount,
        discrepancies,
      };
    });
  }

  /**
   * Run automated Financial Payment & Invoice Settlement Reconciliation
   * Verifies:
   * 1. Each POSTED SalesInvoice's paidAmount matches SUM(PaymentAllocation.allocatedAmount)
   * 2. Each POSTED SalesInvoice's grandTotal - paidAmount == outstandingAmount
   * 3. Each Customer's currentBalance matches SUM(POSTED unpaid/partially-paid invoice outstandingAmount)
   */
  async runFinancialPaymentReconciliation(params: {
    companyId: string;
    branchId?: string;
  }) {
    const companyId = BigInt(params.companyId);

    const invoices = await prisma.salesInvoice.findMany({
      where: {
        companyId,
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        status: 'POSTED',
      },
      include: {
        paymentAllocations: {
          include: {
            paymentTransaction: true,
          },
        },
      },
    });

    const invoiceDiscrepancies: Array<{
      invoiceId: string;
      invoiceNumber: string;
      grandTotal: string;
      recordedPaidAmount: string;
      allocatedPaymentsSum: string;
      recordedOutstanding: string;
      expectedOutstanding: string;
      variance: string;
    }> = [];

    for (const inv of invoices) {
      const grandTotal = toDecimal(inv.grandTotal.toString());
      const recordedPaid = toDecimal(inv.paidAmount.toString());
      const recordedOutstanding = toDecimal(inv.outstandingAmount.toString());

      const allocatedSum = inv.paymentAllocations
        .filter((a) => a.paymentTransaction.status === 'COMPLETED')
        .reduce(
          (sum, a) => sum.plus(toDecimal(a.allocatedAmount.toString())),
          new Decimal(0)
        );

      const expectedOutstanding = grandTotal.minus(allocatedSum);
      const paidVariance = recordedPaid.minus(allocatedSum);
      const outVariance = recordedOutstanding.minus(expectedOutstanding);

      if (!paidVariance.isZero() || !outVariance.isZero()) {
        invoiceDiscrepancies.push({
          invoiceId: inv.id.toString(),
          invoiceNumber: inv.invoiceNumber,
          grandTotal: formatDecimal4(grandTotal),
          recordedPaidAmount: formatDecimal4(recordedPaid),
          allocatedPaymentsSum: formatDecimal4(allocatedSum),
          recordedOutstanding: formatDecimal4(recordedOutstanding),
          expectedOutstanding: formatDecimal4(expectedOutstanding),
          variance: formatDecimal4(
            paidVariance.abs().greaterThan(outVariance.abs()) ? paidVariance : outVariance
          ),
        });
      }
    }

    const customers = await prisma.customer.findMany({
      where: { companyId, isActive: true },
      include: {
        salesInvoices: {
          where: {
            status: 'POSTED',
            paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
          },
        },
      },
    });

    const customerDiscrepancies: Array<{
      customerId: string;
      customerCode: string;
      customerName: string;
      recordedCurrentBalance: string;
      openInvoicesSum: string;
      variance: string;
    }> = [];

    for (const cust of customers) {
      const recordedBal = toDecimal(cust.currentBalance.toString());
      const openInvSum = cust.salesInvoices.reduce(
        (sum, i) => sum.plus(toDecimal(i.outstandingAmount.toString())),
        new Decimal(0)
      );
      const variance = recordedBal.minus(openInvSum);

      if (!variance.isZero()) {
        customerDiscrepancies.push({
          customerId: cust.id.toString(),
          customerCode: cust.customerCode,
          customerName: cust.name,
          recordedCurrentBalance: formatDecimal4(recordedBal),
          openInvoicesSum: formatDecimal4(openInvSum),
          variance: formatDecimal4(variance),
        });
      }
    }

    return {
      isBalanced:
        invoiceDiscrepancies.length === 0 && customerDiscrepancies.length === 0,
      totalInvoicesChecked: invoices.length,
      invoiceDiscrepanciesCount: invoiceDiscrepancies.length,
      invoiceDiscrepancies,
      totalCustomersChecked: customers.length,
      customerBalanceDiscrepanciesCount: customerDiscrepancies.length,
      customerDiscrepancies,
    };
  }
}

export const reconciliationService = new ReconciliationService();


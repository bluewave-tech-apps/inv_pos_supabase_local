/**
 * Idempotent Reconciliation Script: Sync Sales Orders whose SALES_ORDER StockReservation
 * was fulfilled directly via Stock Reservations before the UI/service guard was added.
 *
 * Usage:
 *   pnpm exec tsx --env-file=.env scripts/reconcile-fulfilled-reservations.ts
 */

import 'dotenv/config';
import Decimal from 'decimal.js';
import { Prisma } from '../src/generated/prisma/client.ts';
import { prisma } from '../src/lib/db/prisma.ts';

async function main() {
  const reservations = await prisma.stockReservation.findMany({
    where: {
      referenceType: 'SALES_ORDER',
      status: { in: ['FULFILLED', 'PARTIALLY_FULFILLED'] },
      referenceId: { not: null },
    },
    include: {
      lines: true,
    },
    orderBy: { id: 'asc' },
  });

  console.log(`Found ${reservations.length} fulfilled/partial SALES_ORDER reservations.`);
  let reconciledCount = 0;

  for (const res of reservations) {
    if (!res.referenceId) continue;

    const order = await prisma.salesOrder.findFirst({
      where: {
        companyId: res.companyId,
        orderNumber: res.referenceId,
      },
      include: {
        lines: true,
      },
    });

    if (!order) {
      console.warn(`Skipping ${res.reservationNumber}: SalesOrder ${res.referenceId} not found.`);
      continue;
    }

    // Verify posted SALES_ISSUE inventory transactions exist for this reservation
    const issueTxs = await prisma.inventoryTransaction.findMany({
      where: {
        companyId: res.companyId,
        transactionType: 'SALES_ISSUE',
        status: 'POSTED',
        referenceType: 'STOCK_RESERVATION',
        referenceId: res.reservationNumber,
      },
      include: {
        lines: true,
      },
    });

    if (issueTxs.length === 0) {
      console.warn(
        `Skipping ${order.orderNumber}: reservation ${res.reservationNumber} has no posted SALES_ISSUE transactions.`
      );
      continue;
    }

    // Aggregate posted issued quantities by item + warehouse
    const issuedByKey = new Map<string, Decimal>();
    for (const txRec of issueTxs) {
      for (const txLine of txRec.lines) {
        const key = `${txLine.inventoryItemId.toString()}_${txLine.warehouseId.toString()}`;
        const prev = issuedByKey.get(key) ?? new Decimal(0);
        issuedByKey.set(key, prev.plus(txLine.quantity.toString()));
      }
    }

    const needsSync = order.lines.some((ol) => {
      const key = `${ol.inventoryItemId.toString()}_${ol.warehouseId.toString()}`;
      const issued = Decimal.min(
        new Decimal(ol.orderedQuantity.toString()),
        issuedByKey.get(key) ?? new Decimal(0)
      );
      return new Decimal(ol.fulfilledQuantity.toString()).lt(issued);
    });

    if (!needsSync && order.fulfillmentStatus === 'FULFILLED') {
      console.log(`Order ${order.orderNumber} already reconciled.`);
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const prevState = {
        status: order.status,
        fulfillmentStatus: order.fulfillmentStatus,
      };

      for (const ol of order.lines) {
        const key = `${ol.inventoryItemId.toString()}_${ol.warehouseId.toString()}`;
        const issued = issuedByKey.get(key) ?? new Decimal(0);
        const ordered = new Decimal(ol.orderedQuantity.toString());
        const targetFulfilled = Decimal.min(
          ordered,
          Decimal.max(new Decimal(ol.fulfilledQuantity.toString()), issued)
        );
        const remainingReserved = Decimal.max(0, ordered.minus(targetFulfilled));

        await tx.salesOrderLine.update({
          where: { id: ol.id },
          data: {
            fulfilledQuantity: new Prisma.Decimal(targetFulfilled.toFixed(4)),
            reservedQuantity: new Prisma.Decimal(remainingReserved.toFixed(4)),
          },
        });
      }

      const refreshedLines = await tx.salesOrderLine.findMany({
        where: { salesOrderId: order.id },
      });

      const allFulfilled = refreshedLines.every((l) =>
        new Decimal(l.fulfilledQuantity.toString()).gte(l.orderedQuantity.toString())
      );
      const anyFulfilled = refreshedLines.some((l) =>
        new Decimal(l.fulfilledQuantity.toString()).gt(0)
      );

      const nextStatus = allFulfilled
        ? 'FULFILLED'
        : anyFulfilled
          ? 'PARTIALLY_FULFILLED'
          : order.status;
      const nextFulfillmentStatus = allFulfilled
        ? 'FULFILLED'
        : anyFulfilled
          ? 'PARTIALLY_FULFILLED'
          : 'UNFULFILLED';

      await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          fulfillmentStatus: nextFulfillmentStatus,
        },
      });

      await tx.salesAuditLog.create({
        data: {
          companyId: order.companyId,
          entityName: 'sales_orders',
          entityId: order.id,
          action: 'DISPATCH',
          employeeId: res.createdByEmployeeId ?? order.createdByEmployeeId,
          previousState: prevState,
          newState: {
            reconciledFromReservation: true,
            status: nextStatus,
            fulfillmentStatus: nextFulfillmentStatus,
            reservationNumber: res.reservationNumber,
            inventoryTransactions: issueTxs.map((t) => t.transactionNumber),
          },
        },
      });

      console.log(
        `Reconciled ${order.orderNumber} (ID ${order.id}): ${prevState.status}/${prevState.fulfillmentStatus} -> ${nextStatus}/${nextFulfillmentStatus} via ${issueTxs.map((t) => t.transactionNumber).join(', ')}`
      );
      reconciledCount += 1;
    });
  }

  console.log(`Done. Reconciled ${reconciledCount} sales order(s).`);
}

main()
  .catch((err) => {
    console.error('Reconciliation failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/**
 * Sales Goods Issue Service (T036)
 * Feature: 016-sales-management
 * Executes atomic Inventory Goods Issue deduction for verified PACKED fulfillments:
 * releases soft stock reservations, posts GOODS_ISSUE InventoryTransaction + Ledger,
 * increments SalesOrderLine.fulfilledQuantity, updates SalesOrder fulfillment status,
 * writes immutable audit log, and stages `sales.fulfillment.dispatched` domain event.
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import {
  DispatchFulfillmentRequestSchema,
  type DispatchFulfillmentRequest,
} from '../schemas/sales.schema';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';
import { salesFulfillmentService } from './sales-fulfillment.service';
import {
  toDecimal,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math';
import { countLockService, StockCountLockActiveError } from '@/modules/stock-count/services/count-lock.service';

const stockEngine = new StockPostingEngine();

export class SalesGoodsIssueService {
  async dispatchFulfillment(input: DispatchFulfillmentRequest, actorEmployeeId?: string) {
    const validated = DispatchFulfillmentRequestSchema.parse(input);
    const fulfillmentId = BigInt(validated.fulfillmentId);

    return prisma.$transaction(
      async (tx) => {
        const fulfillment = await tx.salesFulfillment.findUnique({
          where: { id: fulfillmentId },
          include: {
            salesOrder: { include: { lines: true } },
            lines: { include: { batches: true, serials: true } },
          },
        });
        if (!fulfillment) {
          throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
        }

        // Idempotency replay if already dispatched with an inventory transaction
        if (fulfillment.status === 'DISPATCHED' && fulfillment.inventoryTransactionId) {
          return {
            isIdempotentReplay: true,
            fulfillment: await salesFulfillmentService.getFulfillmentById(fulfillment.id.toString()),
            inventoryTransactionId: fulfillment.inventoryTransactionId.toString(),
          };
        }

        if (fulfillment.status !== 'PACKED') {
          throw new Error(
            `Fulfillment ${fulfillment.fulfillmentNumber} must be PACKED before Goods Issue dispatch (current: ${fulfillment.status}).`
          );
        }

        if (actorEmployeeId) {
          await salesAuthService.assertAuthorized({
            companyId: fulfillment.companyId,
            employeeId: actorEmployeeId,
            requiredPermission: 'sales.fulfillment.dispatch',
            branchId: fulfillment.branchId,
            warehouseId: fulfillment.warehouseId,
          });
        }

        // Evaluate Scope-Based Stock Count Operational Lock (Feature 019: T025)
        const lockEval = await countLockService.evaluateLock(
          {
            companyId: fulfillment.companyId.toString(),
            warehouseId: fulfillment.warehouseId.toString(),
          },
          tx
        );
        if (lockEval.isLocked && !lockEval.actionPermitted) {
          throw new StockCountLockActiveError(lockEval);
        }

        const order = fulfillment.salesOrder;
        const dispatchLines: Array<{
          inventoryItemId: string;
          warehouseId: string;
          batchId?: string | null;
          quantity: string;
          direction: 'OUT';
          stockStatus: 'AVAILABLE';
        }> = [];

        for (const fLine of fulfillment.lines) {
          const packedQty = toDecimal(fLine.packedQuantity.toString());
          if (packedQty.lte(0)) {
            throw new Error(
              `Fulfillment line #${fLine.id.toString()} has zero packed quantity; verify packing first.`
            );
          }

          const orderLine = order.lines.find((ol) => ol.id === fLine.salesOrderLineId);
          if (!orderLine) {
            throw new Error(`Linked sales order line #${fLine.salesOrderLineId.toString()} not found.`);
          }

          // Release soft stock reservation on stock_balances with FOR UPDATE lock before physical deduction
          const currentLineReserved = toDecimal(orderLine.reservedQuantity.toString());
          const reserveToRelease = Decimal.min(currentLineReserved, packedQty);

          if (reserveToRelease.gt(0)) {
            const lockedBalances: Array<{ id: bigint; quantity_reserved: Prisma.Decimal }> =
              await tx.$queryRaw`
                SELECT id, quantity_reserved
                FROM public.stock_balances
                WHERE company_id = ${order.companyId}
                  AND inventory_item_id = ${fLine.inventoryItemId}
                  AND warehouse_id = ${fulfillment.warehouseId}
                  AND stock_status = 'AVAILABLE'::"StockStatus"
                ORDER BY quantity_reserved DESC, id ASC
                FOR UPDATE
              `;

            let remRelease = reserveToRelease;
            for (const bRow of lockedBalances) {
              if (remRelease.lte(0)) break;
              const curRes = new Decimal(bRow.quantity_reserved.toString());
              if (curRes.lte(0)) continue;
              const deductRes = Decimal.min(remRelease, curRes);
              remRelease = remRelease.minus(deductRes);
              const nextRes = Decimal.max(0, curRes.minus(deductRes));

              await tx.$executeRaw`
                UPDATE public.stock_balances
                SET quantity_reserved = ${nextRes.toFixed(4)}::numeric,
                    version = version + 1,
                    updated_at = now()
                WHERE id = ${bRow.id}
              `;
            }
          }

          const nextOrderLineFulfilled = toDecimal(orderLine.fulfilledQuantity.toString()).plus(packedQty);
          const nextOrderLineReserved = Decimal.max(0, currentLineReserved.minus(reserveToRelease));

          await tx.salesOrderLine.update({
            where: { id: orderLine.id },
            data: {
              fulfilledQuantity: new Prisma.Decimal(nextOrderLineFulfilled.toFixed(4)),
              reservedQuantity: new Prisma.Decimal(nextOrderLineReserved.toFixed(4)),
            },
          });

          await tx.salesFulfillmentLine.update({
            where: { id: fLine.id },
            data: { dispatchedQuantity: new Prisma.Decimal(packedQty.toFixed(4)) },
          });

          dispatchLines.push({
            inventoryItemId: fLine.inventoryItemId.toString(),
            warehouseId: fulfillment.warehouseId.toString(),
            batchId: fLine.batches[0]?.inventoryBatchId?.toString() ?? null,
            quantity: formatDecimal4(packedQty),
            direction: 'OUT',
            stockStatus: 'AVAILABLE',
          });
        }

        // Execute atomic Inventory Goods Issue deduction + immutable ledger entry
        const actorEmpId = actorEmployeeId ?? order.createdByEmployeeId.toString();
        const postRes = await stockEngine.postTransaction(
          {
            companyId: fulfillment.companyId.toString(),
            warehouseId: fulfillment.warehouseId.toString(),
            transactionType: 'SALES_ISSUE',
            referenceType: 'SALES_FULFILLMENT',
            referenceId: fulfillment.fulfillmentNumber,
            idempotencyKey: validated.idempotencyKey,
            notes: validated.notes ?? `Goods Issue for ${fulfillment.fulfillmentNumber}`,
            lines: dispatchLines,
          },
          actorEmpId,
          tx
        );

        const updatedFulfillment = await tx.salesFulfillment.update({
          where: { id: fulfillment.id },
          data: {
            status: 'DISPATCHED',
            inventoryTransactionId: BigInt(postRes.transactionId),
            dispatchedByEmployeeId: BigInt(actorEmpId),
            dispatchedAt: new Date(),
          },
          include: {
            warehouse: true,
            salesOrder: { include: { customer: true } },
            lines: {
              include: {
                inventoryItem: { include: { productVariant: { include: { product: true } } } },
                batches: true,
                serials: true,
              },
            },
          },
        });

        // Recompute parent SalesOrder fulfillment status
        const refreshedLines = await tx.salesOrderLine.findMany({
          where: { salesOrderId: order.id },
        });
        const allFulfilled = refreshedLines.every((l) =>
          toDecimal(l.fulfilledQuantity.toString()).gte(toDecimal(l.orderedQuantity.toString()))
        );
        const anyFulfilled = refreshedLines.some((l) =>
          toDecimal(l.fulfilledQuantity.toString()).gt(0)
        );
        const nextOrderStatus = allFulfilled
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
            status: nextOrderStatus,
            fulfillmentStatus: nextFulfillmentStatus,
          },
        });

        await tx.stockReservation.updateMany({
          where: {
            companyId: order.companyId,
            referenceType: 'SALES_ORDER',
            referenceId: order.orderNumber,
            status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
          },
          data: {
            status: allFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED',
          },
        });

        await salesAuditService.recordInTx(tx, {
          companyId: fulfillment.companyId,
          entityName: 'sales_fulfillments',
          entityId: fulfillment.id,
          action: 'DISPATCH',
          employeeId: BigInt(actorEmpId),
          previousState: { status: 'PACKED' },
          newState: {
            status: 'DISPATCHED',
            inventoryTransactionId: postRes.transactionId,
            nextOrderStatus,
          },
          domainEvent: {
            eventType: 'sales.fulfillment.dispatched',
            aggregateType: 'SalesFulfillment',
            aggregateId: fulfillment.id.toString(),
            timestamp: new Date().toISOString(),
            payload: {
              companyId: fulfillment.companyId.toString(),
              branchId: fulfillment.branchId.toString(),
              warehouseId: fulfillment.warehouseId.toString(),
              salesOrderId: order.id.toString(),
              fulfillmentId: fulfillment.id.toString(),
              fulfillmentNumber: fulfillment.fulfillmentNumber,
              inventoryTransactionId: postRes.transactionId,
              actorEmployeeId: actorEmpId,
            },
          },
        });

        return {
          isIdempotentReplay: false,
          fulfillment: salesFulfillmentService.mapFulfillmentDTO(updatedFulfillment),
          inventoryTransactionId: postRes.transactionId,
        };
      },
      { maxWait: 10000, timeout: 30000 }
    );
  }
}

export const salesGoodsIssueService = new SalesGoodsIssueService();

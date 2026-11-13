/**
 * Split Warehouse Fulfillment Service
 * Feature: 010-transactions-management (US2: T023)
 *
 * Supports dispatching partial or full line quantities from multiple warehouses
 * (e.g., 30 units from Branch Warehouse W1 and 20 units from Central Warehouse CW),
 * releasing soft reservations as they are fulfilled, deducting physical stock,
 * updating SalesOrder status (PARTIALLY_FULFILLED -> FULFILLED), and generating
 * a linked Sales Invoice for the fulfilled quantities.
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { salesInvoiceService } from './sales-invoice.service';
import { salesOrderService } from './sales-order.service';
import {
  calculateTransactionLine,
  toDecimal,
  formatDecimal4,
} from '@/modules/transactions/utils/currency-math';
import {
  FulfillSalesOrderRequestSchema,
  type FulfillSalesOrderRequest,
} from '../schemas/sales.schema';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';

export class SalesFulfillmentService {
  /**
   * Execute Split Warehouse Fulfillment for a Confirmed or Partially Fulfilled Sales Order
   */
  async fulfillSalesOrder(
    input: FulfillSalesOrderRequest,
    actorEmployeeId?: string
  ) {
    const validated = FulfillSalesOrderRequestSchema.parse(input);
    const salesOrderId = BigInt(validated.salesOrderId);

    return await prisma.$transaction(
      async (tx) => {
        // Idempotency check if invoice was already created for this fulfillment key
        const existingInvoice = await tx.salesInvoice.findUnique({
          where: { idempotencyKey: validated.idempotencyKey },
        });
        if (existingInvoice) {
          const orderDto = await salesOrderService.getSalesOrderById(validated.salesOrderId);
          const invDto = await salesInvoiceService.getSalesInvoiceById(
            existingInvoice.id.toString()
          );
          return {
            isIdempotentReplay: true,
            order: orderDto,
            invoice: invDto,
          };
        }

        const order = await tx.salesOrder.findUnique({
          where: { id: salesOrderId },
          include: {
            lines: {
              include: {
                inventoryItem: true,
              },
            },
          },
        });

        if (!order) {
          throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
        }

        if (order.status !== 'CONFIRMED' && order.status !== 'PARTIALLY_FULFILLED') {
          throw new Error(
            `Sales Order ${order.orderNumber} cannot be fulfilled in ${order.status} status. Confirm the order first.`
          );
        }

        const invoiceLineInputs: Array<{
          inventoryItemId: string;
          warehouseId: string;
          quantity: string;
          unitOfMeasureId: string;
          unitPrice: string;
          discountAmount: string;
          taxAmount: string;
          locationId?: string | null;
          batchId?: string | null;
        }> = [];

        for (const fItem of validated.fulfillments) {
          const orderLine = order.lines.find(
            (l) => l.id.toString() === fItem.salesOrderLineId
          );
          if (!orderLine) {
            throw new Error(
              `Sales Order line #${fItem.salesOrderLineId} does not belong to order ${order.orderNumber}.`
            );
          }

          const fulfillWhId = BigInt(fItem.warehouseId);
          if (orderLine.warehouseId !== fulfillWhId) {
            throw new Error(
              `Warehouse mismatch on line #${fItem.salesOrderLineId}: allocated to warehouse #${orderLine.warehouseId.toString()}, fulfillment requested from #${fItem.warehouseId}.`
            );
          }

          const orderedQty = toDecimal(orderLine.orderedQuantity.toString());
          const alreadyFulfilled = toDecimal(orderLine.fulfilledQuantity.toString());
          const remainingUnfulfilled = orderedQty.minus(alreadyFulfilled);
          const fulfillQty = toDecimal(fItem.fulfillQuantity);

          if (fulfillQty.greaterThan(remainingUnfulfilled)) {
            throw new Error(
              `Fulfillment quantity (${fulfillQty.toFixed(
                4
              )}) exceeds remaining unfulfilled quantity (${remainingUnfulfilled.toFixed(
                4
              )}) on line #${fItem.salesOrderLineId}.`
            );
          }

          // Decrement reserved quantity on stock_balances for this warehouse before physical deduction
          const currentLineReserved = toDecimal(orderLine.reservedQuantity.toString());
          const reserveToRelease = Decimal.min(currentLineReserved, fulfillQty);

          if (reserveToRelease.greaterThan(0)) {
            const lockedBalances: Array<{ id: bigint; quantity_reserved: Prisma.Decimal }> =
              await tx.$queryRaw`
                SELECT id, quantity_reserved
                FROM public.stock_balances
                WHERE company_id = ${order.companyId}
                  AND inventory_item_id = ${orderLine.inventoryItemId}
                  AND warehouse_id = ${fulfillWhId}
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

          const nextFulfilled = alreadyFulfilled.plus(fulfillQty);
          const nextReserved = Decimal.max(0, currentLineReserved.minus(reserveToRelease));

          await tx.salesOrderLine.update({
            where: { id: orderLine.id },
            data: {
              fulfilledQuantity: new Prisma.Decimal(nextFulfilled.toFixed(4)),
              reservedQuantity: new Prisma.Decimal(nextReserved.toFixed(4)),
            },
          });

          // Calculate pro-rated line discount and tax for the fulfilled quantity
          const lineCalc = calculateTransactionLine({
            quantity: fulfillQty.toFixed(4),
            unitPrice: orderLine.unitPrice.toString(),
            discountPercent: orderLine.discountPercent.toString(),
            taxRatePercent: orderLine.taxRate.toString(),
          });

          invoiceLineInputs.push({
            inventoryItemId: orderLine.inventoryItemId.toString(),
            warehouseId: fulfillWhId.toString(),
            quantity: formatDecimal4(fulfillQty),
            unitOfMeasureId: orderLine.inventoryItem.stockUomId.toString(),
            unitPrice: formatDecimal4(orderLine.unitPrice.toString()),
            discountAmount: lineCalc.discountAmount,
            taxAmount: lineCalc.taxAmount,
            locationId: fItem.locationId ?? null,
            batchId: fItem.batchId ?? null,
          });
        }

        // Recalculate overall SalesOrder status
        const updatedLines = await tx.salesOrderLine.findMany({
          where: { salesOrderId: order.id },
        });

        const allFullyFulfilled = updatedLines.every((l) =>
          toDecimal(l.fulfilledQuantity.toString()).greaterThanOrEqualTo(
            toDecimal(l.orderedQuantity.toString())
          )
        );

        if (!allFullyFulfilled && order.salesChannelId) {
          const orderSettings = await tx.salesChannelOrderSettings.findUnique({
            where: { salesChannelId: order.salesChannelId },
          });
          if (orderSettings?.allowPartialFulfillment === false) {
            throw new Error('Partial fulfillment is not permitted for this sales channel.');
          }
        }

        const nextOrderStatus = allFullyFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED';

        const updatedOrder = await tx.salesOrder.update({
          where: { id: order.id },
          data: { status: nextOrderStatus },
          include: {
            customer: true,
            branch: true,
            salesInvoices: true,
            lines: {
              include: {
                inventoryItem: {
                  include: { productVariant: { include: { product: true } } },
                },
                warehouse: true,
              },
            },
          },
        });

        // Create and post Sales Invoice for the fulfilled lines (also deducts physical stock via TransactionPostingEngine)
        const primaryWarehouseId = invoiceLineInputs[0].warehouseId;
        const createdInvoice = await salesInvoiceService.createAndPostSalesInvoice(
          {
            companyId: order.companyId.toString(),
            customerId: order.customerId.toString(),
            branchId: order.branchId.toString(),
            warehouseId: primaryWarehouseId,
            currencyId: order.currencyId,
            exchangeRate: order.exchangeRate.toString(),
            salesOrderId: order.id.toString(),
            salesChannel: order.salesChannel,
            salesChannelId: order.salesChannelId ?? null,
            items: invoiceLineInputs,
            notes: `Fulfillment of Sales Order ${order.orderNumber}`,
            idempotencyKey: validated.idempotencyKey,
          },
          actorEmployeeId || order.createdByEmployeeId.toString(),
          tx
        );

        if (order.salesChannelId) {
          await salesChannelExecutionService.emitReadyForShipmentEventIfEligible(tx, {
            companyId: order.companyId.toString(),
            salesOrderId: order.id.toString(),
            triggerStage: 'ON_FULFILLMENT_CREATED',
          });
        }

        // Reload order with newly linked invoice
        const finalOrder = await tx.salesOrder.findUniqueOrThrow({
          where: { id: order.id },
          include: {
            customer: true,
            branch: true,
            salesInvoices: true,
            lines: {
              include: {
                inventoryItem: {
                  include: { productVariant: { include: { product: true } } },
                },
                warehouse: true,
              },
            },
          },
        });

        return {
          isIdempotentReplay: false,
          order: salesOrderService.mapSalesOrderDTO(finalOrder),
          invoice: createdInvoice,
        };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      }
    );
  }
}

export const salesFulfillmentService = new SalesFulfillmentService();


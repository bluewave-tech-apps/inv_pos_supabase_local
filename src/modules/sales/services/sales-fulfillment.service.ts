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
  CreateFulfillmentRequestSchema,
  UpdatePickingProgressSchema,
  VerifyPackingRequestSchema,
  type FulfillSalesOrderRequest,
  type CreateFulfillmentRequest,
  type UpdatePickingProgressRequest,
  type VerifyPackingRequest,
} from '../schemas/sales.schema';
import { salesChannelExecutionService } from '@/modules/sales-channels/services/sales-channel-execution.service';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';

const stockEngine = new StockPostingEngine();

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
        // Idempotency check if invoice or inventory transaction was already created for this fulfillment key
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

        const existingStockTx = await tx.inventoryTransaction.findUnique({
          where: { idempotencyKey: validated.idempotencyKey },
        });
        if (existingStockTx) {
          const orderDto = await salesOrderService.getSalesOrderById(validated.salesOrderId);
          return {
            isIdempotentReplay: true,
            order: orderDto,
            invoice: null,
            inventoryTransactionId: existingStockTx.id.toString(),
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

        if (order.status !== 'CONFIRMED' && order.status !== 'PROCESSING' && order.status !== 'PARTIALLY_FULFILLED') {
          throw new Error(
            `Sales Order ${order.orderNumber} cannot be fulfilled in ${order.status} status. Confirm the order first.`
          );
        }

        let hasUninvoicedQuantity = false;
        const stockIssueLines: Array<{
          inventoryItemId: string;
          warehouseId: string;
          locationId?: string | null;
          batchId?: string | null;
          stockStatus: 'AVAILABLE';
          quantity: string;
          direction: 'OUT';
        }> = [];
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

          const invoicedQty = toDecimal((orderLine.invoicedQuantity ?? 0).toString());
          if (orderedQty.minus(invoicedQty).greaterThan(0)) {
            hasUninvoicedQuantity = true;
          }

          stockIssueLines.push({
            inventoryItemId: orderLine.inventoryItemId.toString(),
            warehouseId: fulfillWhId.toString(),
            locationId: fItem.locationId ?? null,
            batchId: fItem.batchId ?? null,
            stockStatus: 'AVAILABLE',
            quantity: formatDecimal4(fulfillQty),
            direction: 'OUT',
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

        // Keep SALES_ORDER StockReservation lines & status aligned with dispatched quantities
        const linkedReservation = await tx.stockReservation.findFirst({
          where: {
            companyId: order.companyId,
            referenceType: 'SALES_ORDER',
            referenceId: order.orderNumber,
            status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
          },
          include: { lines: true },
        });
        if (linkedReservation) {
          for (const fItem of validated.fulfillments) {
            const orderLine = order.lines.find((l) => l.id.toString() === fItem.salesOrderLineId);
            if (!orderLine) continue;
            let remToMark = toDecimal(fItem.fulfillQuantity);
            for (const rLine of linkedReservation.lines) {
              if (remToMark.lte(0)) break;
              if (
                rLine.inventoryItemId !== orderLine.inventoryItemId ||
                rLine.warehouseId !== BigInt(fItem.warehouseId)
              ) {
                continue;
              }
              const resQty = toDecimal(rLine.quantityReserved.toString());
              const fulQty = toDecimal(rLine.quantityFulfilled.toString());
              const relQty = toDecimal(rLine.quantityReleased.toString());
              const remRes = Decimal.max(0, resQty.minus(fulQty).minus(relQty));
              if (remRes.lte(0)) continue;
              const inc = Decimal.min(remToMark, remRes);
              remToMark = remToMark.minus(inc);
              await tx.stockReservationLine.update({
                where: { id: rLine.id },
                data: {
                  quantityFulfilled: new Prisma.Decimal(fulQty.plus(inc).toFixed(4)),
                },
              });
            }
          }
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
        const nextFulfillmentStatus = allFullyFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED';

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
            status: allFullyFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED',
          },
        });

        const primaryWarehouseId = invoiceLineInputs[0].warehouseId;
        const effectiveActorId = actorEmployeeId || order.createdByEmployeeId.toString();
        let createdInvoice = null;
        let inventoryTransactionId: string | null = null;

        // Only generate & post a new invoice when requested AND lines still have uninvoiced quantity.
        // Otherwise, post SALES_ISSUE directly without creating a duplicate invoice.
        if (validated.generateInvoice && hasUninvoicedQuantity) {
          createdInvoice = await salesInvoiceService.createAndPostSalesInvoice(
            {
              companyId: order.companyId.toString(),
              customerId: order.customerId.toString(),
              branchId: order.branchId.toString(),
              warehouseId: primaryWarehouseId,
              currencyId: order.currencyId,
              exchangeRate: order.exchangeRate.toString(),
              salesOrderId: order.id.toString(),
              salesChannelId: order.salesChannelId ?? null,
              items: invoiceLineInputs,
              notes: `Fulfillment of Sales Order ${order.orderNumber}`,
              idempotencyKey: validated.idempotencyKey,
            },
            effectiveActorId,
            tx
          );
          inventoryTransactionId = createdInvoice.inventoryTransactionId ?? null;
        } else {
          const postRes = await stockEngine.postTransaction(
            {
              companyId: order.companyId.toString(),
              warehouseId: primaryWarehouseId,
              transactionType: 'SALES_ISSUE',
              referenceType: 'SALES_ORDER',
              referenceId: order.orderNumber,
              idempotencyKey: validated.idempotencyKey,
              notes: `Goods Issue for Sales Order ${order.orderNumber}`,
              lines: stockIssueLines,
            },
            effectiveActorId,
            tx
          );
          inventoryTransactionId = postRes.transactionId;
        }

        if (order.salesChannelId) {
          await salesChannelExecutionService.emitReadyForShipmentEventIfEligible(tx, {
            companyId: order.companyId.toString(),
            salesOrderId: order.id.toString(),
            triggerStage: 'MANUAL',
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
          inventoryTransactionId,
        };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      }
    );
  }

  /**
   * Create a staged warehouse fulfillment batch (T034)
   */
  async createFulfillment(input: CreateFulfillmentRequest, actorEmployeeId?: string) {
    const validated = CreateFulfillmentRequestSchema.parse(input);
    const salesOrderId = BigInt(validated.salesOrderId);
    const warehouseId = BigInt(validated.warehouseId);

    return prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: salesOrderId },
        include: {
          lines: true,
          fulfillments: {
            where: { status: { not: 'CANCELLED' } },
            include: { lines: true },
          },
        },
      });
      if (!order) {
        throw new Error(`Sales Order #${validated.salesOrderId} not found.`);
      }
      if (
        order.status !== 'CONFIRMED' &&
        order.status !== 'PROCESSING' &&
        order.status !== 'PARTIALLY_FULFILLED'
      ) {
        throw new Error(`Cannot create fulfillment for order in ${order.status} status.`);
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: order.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.fulfillment.create',
          branchId: order.branchId,
          warehouseId,
        });
      }

      const linesToCreate: Array<{
        salesOrderLineId: bigint;
        inventoryItemId: bigint;
        requestedQuantity: Prisma.Decimal;
        unitOfMeasureId: bigint;
      }> = [];

      for (const reqLine of validated.lines) {
        const orderLine = order.lines.find((l) => l.id.toString() === reqLine.salesOrderLineId);
        if (!orderLine) {
          throw new Error(`Order line #${reqLine.salesOrderLineId} not found on order ${order.orderNumber}.`);
        }

        const requestedQty = toDecimal(reqLine.requestedQuantity);
        if (requestedQty.lte(0)) {
          throw new Error('Requested fulfillment quantity must be positive.');
        }

        // Sum requested quantities from existing active (not yet dispatched/cancelled) fulfillments + already fulfilled
        const pendingAllocated = order.fulfillments
          .filter((f) => f.status !== 'DISPATCHED' && f.status !== 'DELIVERED')
          .flatMap((f) => f.lines)
          .filter((fl) => fl.salesOrderLineId === orderLine.id)
          .reduce((acc, fl) => acc.plus(toDecimal(fl.requestedQuantity.toString())), new Decimal(0));

        const alreadyFulfilled = toDecimal(orderLine.fulfilledQuantity.toString());
        const remainingAllocatable = toDecimal(orderLine.orderedQuantity.toString())
          .minus(alreadyFulfilled)
          .minus(pendingAllocated);

        if (requestedQty.gt(remainingAllocatable)) {
          throw new Error(
            `Requested quantity (${requestedQty.toFixed(4)}) exceeds remaining allocatable quantity (${remainingAllocatable.toFixed(4)}) on line #${reqLine.salesOrderLineId}.`
          );
        }

        const invItem = await tx.inventoryItem.findUniqueOrThrow({
          where: { id: orderLine.inventoryItemId },
          select: { stockUomId: true },
        });

        linesToCreate.push({
          salesOrderLineId: orderLine.id,
          inventoryItemId: orderLine.inventoryItemId,
          requestedQuantity: new Prisma.Decimal(requestedQty.toFixed(4)),
          unitOfMeasureId: orderLine.unitOfMeasureId ?? invItem.stockUomId,
        });
      }

      const seqCount = (await tx.salesFulfillment.count({ where: { salesOrderId } })) + 1;
      const fulfillmentNumber = `FUL-${order.orderNumber}-${String(seqCount).padStart(2, '0')}`;

      // Resolve immutable shipping address & recipient snapshot at fulfillment creation
      let resolvedShippingAddressId: bigint | null = order.shippingAddressId ?? null;
      let resolvedRecipientName: string | null = validated.deliveryContactName ?? null;
      let resolvedRecipientPhone: string | null = validated.deliveryPhone ?? null;

      if (validated.shippingAddressId) {
        const custAddr = await tx.customerAddress.findFirst({
          where: {
            OR: [
              { id: BigInt(validated.shippingAddressId) },
              { addressId: BigInt(validated.shippingAddressId) },
            ],
            customerId: order.customerId,
            companyId: order.companyId,
            isActive: true,
            deletedAt: null,
          },
        });
        if (custAddr) {
          resolvedShippingAddressId = custAddr.addressId;
          resolvedRecipientName = resolvedRecipientName ?? custAddr.recipientName ?? null;
          resolvedRecipientPhone = resolvedRecipientPhone ?? custAddr.recipientPhone ?? null;
        } else {
          resolvedShippingAddressId = BigInt(validated.shippingAddressId);
        }
      }

      if (!resolvedRecipientName || !resolvedRecipientPhone) {
        const cust = await tx.customer.findUnique({
          where: { id: order.customerId },
          select: { name: true, phone: true },
        });
        resolvedRecipientName = resolvedRecipientName ?? cust?.name ?? null;
        resolvedRecipientPhone = resolvedRecipientPhone ?? cust?.phone ?? null;
      }

      const fulfillment = await tx.salesFulfillment.create({
        data: {
          companyId: order.companyId,
          branchId: order.branchId,
          warehouseId,
          salesOrderId: order.id,
          fulfillmentNumber,
          status: 'PENDING',
          carrierCode: validated.carrierCode ?? null,
          trackingNumber: validated.trackingNumber ?? null,
          deliveryContactName: resolvedRecipientName,
          deliveryPhone: resolvedRecipientPhone,
          shippingAddressId: resolvedShippingAddressId,
          notes: validated.notes ?? null,
          lines: {
            create: linesToCreate,
          },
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

      if (order.status === 'CONFIRMED') {
        await tx.salesOrder.update({
          where: { id: order.id },
          data: { status: 'PROCESSING' },
        });
      }

      await salesAuditService.recordInTx(tx, {
        companyId: order.companyId,
        entityName: 'sales_fulfillments',
        entityId: fulfillment.id,
        action: 'CREATE',
        employeeId: actorEmployeeId ? BigInt(actorEmployeeId) : order.createdByEmployeeId,
        newState: {
          fulfillmentNumber,
          warehouseId: warehouseId.toString(),
          linesCount: linesToCreate.length,
        },
      });

      return this.mapFulfillmentDTO(fulfillment);
    });
  }

  /**
   * Update picking progress & optional batch/serial tracking (T035)
   */
  async updatePicking(input: UpdatePickingProgressRequest, actorEmployeeId?: string) {
    const validated = UpdatePickingProgressSchema.parse(input);
    const fulfillmentId = BigInt(validated.fulfillmentId);

    return prisma.$transaction(async (tx) => {
      const fulfillment = await tx.salesFulfillment.findUnique({
        where: { id: fulfillmentId },
        include: { lines: true },
      });
      if (!fulfillment) {
        throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
      }
      if (fulfillment.status !== 'PENDING' && fulfillment.status !== 'PICKING') {
        throw new Error(`Cannot record picking in ${fulfillment.status} status.`);
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: fulfillment.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.fulfillment.pick',
          branchId: fulfillment.branchId,
          warehouseId: fulfillment.warehouseId,
        });
      }

      for (const reqLine of validated.lines) {
        const fLine = fulfillment.lines.find((l) => l.id.toString() === reqLine.fulfillmentLineId);
        if (!fLine) {
          throw new Error(`Fulfillment line #${reqLine.fulfillmentLineId} not found.`);
        }
        const pickedQty = toDecimal(reqLine.pickedQuantity);
        if (pickedQty.gt(toDecimal(fLine.requestedQuantity.toString()))) {
          throw new Error(
            `Picked quantity (${pickedQty.toFixed(4)}) exceeds requested quantity (${fLine.requestedQuantity.toString()}).`
          );
        }

        await tx.salesFulfillmentLine.update({
          where: { id: fLine.id },
          data: { pickedQuantity: new Prisma.Decimal(pickedQty.toFixed(4)) },
        });

        if (reqLine.batchId) {
          await tx.salesFulfillmentBatch.deleteMany({ where: { fulfillmentLineId: fLine.id } });
          await tx.salesFulfillmentBatch.create({
            data: {
              fulfillmentLineId: fLine.id,
              inventoryBatchId: BigInt(reqLine.batchId),
              allocatedQuantity: new Prisma.Decimal(pickedQty.toFixed(4)),
            },
          });
        }

        if (reqLine.serialNumbers && reqLine.serialNumbers.length > 0) {
          await tx.salesFulfillmentSerial.deleteMany({ where: { fulfillmentLineId: fLine.id } });
          for (const sn of reqLine.serialNumbers) {
            const serialRec = await tx.inventorySerialNumber.findFirst({
              where: {
                companyId: fulfillment.companyId,
                inventoryItemId: fLine.inventoryItemId,
                serialNumber: sn,
              },
            });
            if (!serialRec) {
              throw new Error(`Serial number '${sn}' not found for item #${fLine.inventoryItemId.toString()}.`);
            }
            await tx.salesFulfillmentSerial.create({
              data: {
                fulfillmentLineId: fLine.id,
                inventorySerialNumberId: serialRec.id,
                serialNumber: sn,
              },
            });
          }
        }
      }

      const updated = await tx.salesFulfillment.update({
        where: { id: fulfillmentId },
        data: {
          status: 'PICKING',
          pickedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : fulfillment.pickedByEmployeeId,
          pickedAt: new Date(),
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

      await salesAuditService.recordInTx(tx, {
        companyId: fulfillment.companyId,
        entityName: 'sales_fulfillments',
        entityId: fulfillment.id,
        action: 'PICK',
        employeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
        previousState: { status: fulfillment.status },
        newState: { status: 'PICKING' },
      });

      return this.mapFulfillmentDTO(updated);
    });
  }

  /**
   * Verify packing quantities (Packed <= Picked) and transition to PACKED (T035)
   */
  async verifyPacking(input: VerifyPackingRequest, actorEmployeeId?: string) {
    const validated = VerifyPackingRequestSchema.parse(input);
    const fulfillmentId = BigInt(validated.fulfillmentId);

    return prisma.$transaction(async (tx) => {
      const fulfillment = await tx.salesFulfillment.findUnique({
        where: { id: fulfillmentId },
        include: { lines: true },
      });
      if (!fulfillment) {
        throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
      }
      if (fulfillment.status !== 'PICKING' && fulfillment.status !== 'PACKED') {
        throw new Error(`Cannot pack fulfillment in ${fulfillment.status} status. Pick items first.`);
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: fulfillment.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.fulfillment.pack',
          branchId: fulfillment.branchId,
          warehouseId: fulfillment.warehouseId,
        });
      }

      for (const reqLine of validated.lines) {
        const fLine = fulfillment.lines.find((l) => l.id.toString() === reqLine.fulfillmentLineId);
        if (!fLine) {
          throw new Error(`Fulfillment line #${reqLine.fulfillmentLineId} not found.`);
        }
        const packedQty = toDecimal(reqLine.packedQuantity);
        if (packedQty.gt(toDecimal(fLine.pickedQuantity.toString()))) {
          throw new Error(
            `Packed quantity (${packedQty.toFixed(4)}) exceeds picked quantity (${fLine.pickedQuantity.toString()}).`
          );
        }

        await tx.salesFulfillmentLine.update({
          where: { id: fLine.id },
          data: { packedQuantity: new Prisma.Decimal(packedQty.toFixed(4)) },
        });
      }

      const updated = await tx.salesFulfillment.update({
        where: { id: fulfillmentId },
        data: {
          status: 'PACKED',
          packedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : fulfillment.packedByEmployeeId,
          packedAt: new Date(),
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

      await salesAuditService.recordInTx(tx, {
        companyId: fulfillment.companyId,
        entityName: 'sales_fulfillments',
        entityId: fulfillment.id,
        action: 'PACK',
        employeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
        previousState: { status: fulfillment.status },
        newState: { status: 'PACKED' },
      });

      return this.mapFulfillmentDTO(updated);
    });
  }

  async listFulfillments(params: {
    companyId: string | bigint;
    warehouseId?: string;
    status?: string;
    salesOrderId?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = params.page || 1;
    const pageSize = params.pageSize || 20;
    const where: Prisma.SalesFulfillmentWhereInput = {
      companyId: BigInt(params.companyId),
      ...(params.warehouseId ? { warehouseId: BigInt(params.warehouseId) } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.salesOrderId ? { salesOrderId: BigInt(params.salesOrderId) } : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.salesFulfillment.count({ where }),
      prisma.salesFulfillment.findMany({
        where,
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
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => this.mapFulfillmentDTO(r)),
    };
  }

  async getFulfillmentById(fulfillmentId: string) {
    const row = await prisma.salesFulfillment.findUnique({
      where: { id: BigInt(fulfillmentId) },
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
    if (!row) {
      throw new Error(`Fulfillment #${fulfillmentId} not found.`);
    }
    return this.mapFulfillmentDTO(row);
  }

  public mapFulfillmentDTO(f: any) {
    return {
      id: f.id.toString(),
      companyId: f.companyId.toString(),
      branchId: f.branchId.toString(),
      warehouseId: f.warehouseId.toString(),
      warehouseName: f.warehouse?.name || '',
      salesOrderId: f.salesOrderId.toString(),
      orderNumber: f.salesOrder?.orderNumber || '',
      customerName: f.salesOrder?.customer?.name || '',
      fulfillmentNumber: f.fulfillmentNumber,
      status: f.status,
      inventoryTransactionId: f.inventoryTransactionId ? f.inventoryTransactionId.toString() : null,
      carrierCode: f.carrierCode,
      trackingNumber: f.trackingNumber,
      pickedAt: f.pickedAt ? f.pickedAt.toISOString() : null,
      packedAt: f.packedAt ? f.packedAt.toISOString() : null,
      dispatchedAt: f.dispatchedAt ? f.dispatchedAt.toISOString() : null,
      createdAt: f.createdAt.toISOString(),
      lines: (f.lines || []).map((l: any) => ({
        id: l.id.toString(),
        salesOrderLineId: l.salesOrderLineId.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        itemName:
          l.inventoryItem?.productVariant?.product?.name ||
          l.inventoryItem?.inventoryCode ||
          'Item',
        itemSku: l.inventoryItem?.productVariant?.sku || l.inventoryItem?.inventoryCode || '',
        requestedQuantity: formatDecimal4(l.requestedQuantity.toString()),
        pickedQuantity: formatDecimal4(l.pickedQuantity.toString()),
        packedQuantity: formatDecimal4(l.packedQuantity.toString()),
        dispatchedQuantity: formatDecimal4(l.dispatchedQuantity.toString()),
        serials: (l.serials || []).map((s: any) => s.serialNumber),
        batches: (l.batches || []).map((b: any) => ({
          batchId: b.inventoryBatchId.toString(),
          quantity: formatDecimal4(b.allocatedQuantity.toString()),
        })),
      })),
    };
  }

  /**
   * Data-minimized projection for Delivery Drivers (T043):
   * Exposes ONLY recipient name, phone, and shipping address snapshot for the assigned fulfillment.
   * Zero customer directory, credit limit, tax ID, notes, or document fields.
   */
  async getDeliveryDriverFulfillmentProjection(
    companyId: string | bigint,
    fulfillmentId: string | bigint
  ) {
    const f = await prisma.salesFulfillment.findFirst({
      where: {
        id: BigInt(String(fulfillmentId)),
        companyId: BigInt(String(companyId)),
      },
      select: {
        id: true,
        fulfillmentNumber: true,
        status: true,
        carrierCode: true,
        trackingNumber: true,
        deliveryContactName: true,
        deliveryPhone: true,
        shippingAddress: {
          select: {
            cityName: true,
            district: true,
            street: true,
            buildingNumber: true,
            floorNumber: true,
            apartmentNumber: true,
            postalCode: true,
            latitude: true,
            longitude: true,
          },
        },
      },
    });

    if (!f) {
      throw new Error(`Fulfillment #${fulfillmentId} not found.`);
    }

    return {
      fulfillmentId: f.id.toString(),
      fulfillmentNumber: f.fulfillmentNumber,
      status: f.status,
      carrierCode: f.carrierCode,
      trackingNumber: f.trackingNumber,
      recipientName: f.deliveryContactName,
      recipientPhone: f.deliveryPhone,
      shippingAddress: f.shippingAddress
        ? {
            cityName: f.shippingAddress.cityName,
            district: f.shippingAddress.district,
            street: f.shippingAddress.street,
            buildingNumber: f.shippingAddress.buildingNumber,
            floorNumber: f.shippingAddress.floorNumber,
            apartmentNumber: f.shippingAddress.apartmentNumber,
            postalCode: f.shippingAddress.postalCode,
            latitude: f.shippingAddress.latitude ? Number(f.shippingAddress.latitude) : null,
            longitude: f.shippingAddress.longitude ? Number(f.shippingAddress.longitude) : null,
          }
        : null,
    };
  }
}

export const salesFulfillmentService = new SalesFulfillmentService();


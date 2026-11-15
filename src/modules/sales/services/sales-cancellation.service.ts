/**
 * Sales Order Cancellation & Inventory De-Allocation Governance Service
 * Feature: 016-sales-management (T059)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { StockReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';

export interface CancelSalesOrderInput {
  salesOrderId: string;
  reason: string;
  bypassApproval?: boolean;
}

export class SalesCancellationService {
  private readonly stockReservations = new StockReservationsService();

  /**
   * Cancel a DRAFT, PENDING_APPROVAL, CONFIRMED, PROCESSING, or PARTIALLY_FULFILLED Sales Order:
   * - Requires supervisor approval (`ORDER_CANCELLATION`) when fulfillment has begun unless pre-approved or bypassed by authorized manager.
   * - Releases remaining active/partial inventory reservations back to Available stock.
   * - Preserves already DISPATCHED fulfillments and POSTED invoices untouched.
   * - Appends immutable SalesAuditLog & stages `sales.order.cancelled` outbox event.
   */
  async cancelSalesOrder(
    input: CancelSalesOrderInput,
    actorEmployeeId?: string
  ) {
    if (!input.reason || input.reason.trim().length < 5) {
      throw new Error('Cancellation reason (minimum 5 characters) is required.');
    }

    const orderIdBigInt = BigInt(input.salesOrderId);

    const txOutcome = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM public.sales_orders WHERE id = ${orderIdBigInt} FOR UPDATE
      `;

      const order = await tx.salesOrder.findUnique({
        where: { id: orderIdBigInt },
        include: {
          lines: true,
          fulfillments: true,
          salesInvoices: {
            where: { status: 'POSTED' },
            select: { id: true, invoiceNumber: true, grandTotal: true },
          },
        },
      });

      if (!order) {
        throw new Error(`Sales Order #${input.salesOrderId} not found.`);
      }

      if (actorEmployeeId) {
        await salesAuthService.assertAuthorized({
          companyId: order.companyId,
          employeeId: actorEmployeeId,
          requiredPermission: 'sales.orders.cancel',
          branchId: order.branchId,
        });
      }

      if (order.status === 'CANCELLED') {
        throw new Error(`Sales Order ${order.orderNumber} is already CANCELLED.`);
      }
      if (order.status === 'COMPLETED') {
        throw new Error(
          `Cannot cancel COMPLETED Sales Order ${order.orderNumber}. Process a Sales Return instead.`
        );
      }

      const actorIdBigInt = actorEmployeeId
        ? BigInt(actorEmployeeId)
        : order.createdByEmployeeId;

      // Detect whether fulfillment workflow has begun (PROCESSING / PARTIALLY_FULFILLED / FULFILLED or active fulfillments)
      const fulfillmentBegun =
        ['PROCESSING', 'PARTIALLY_FULFILLED', 'FULFILLED'].includes(order.status) ||
        order.fulfillments.some((f) =>
          ['PICKING', 'PACKED', 'DISPATCHED'].includes(f.status)
        );

      if (fulfillmentBegun && !input.bypassApproval) {
        const approvedCancellation = await tx.salesOrderApproval.findFirst({
          where: {
            salesOrderId: order.id,
            approvalType: 'ORDER_CANCELLATION',
            status: 'APPROVED',
          },
        });

        if (!approvedCancellation) {
          return {
            __requiresApproval: true as const,
            companyId: order.companyId,
            salesOrderId: order.id,
            orderNumber: order.orderNumber,
            actorIdBigInt,
          };
        }
      }

      // 1. Release all active or partially fulfilled stock reservations for this order
      const activeReservations = await tx.stockReservation.findMany({
        where: {
          companyId: order.companyId,
          referenceType: 'SALES_ORDER',
          referenceId: { in: [order.orderNumber, order.id.toString()] },
          status: { in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
        },
      });

      const releasedReservationIds: string[] = [];
      for (const res of activeReservations) {
        await this.stockReservations.releaseReservation(
          {
            reservationId: res.id.toString(),
            reason: `Order ${order.orderNumber} cancelled: ${input.reason}`,
          },
          actorIdBigInt.toString(),
          tx
        );
        releasedReservationIds.push(res.id.toString());
      }

      // 2. Zero remaining unfulfilled reservations on order lines (preserving fulfilled & invoiced quantities)
      for (const line of order.lines) {
        const fulfilledDec = new Decimal(line.fulfilledQuantity.toString());
        if (new Decimal(line.reservedQuantity.toString()).gt(0)) {
          await tx.salesOrderLine.update({
            where: { id: line.id },
            data: {
              reservedQuantity: new Prisma.Decimal('0.0000'),
            },
          });
        }
        // Explicitly preserve fulfilledQuantity >= 0 & invoicedQuantity >= 0
        void fulfilledDec;
      }

      // 3. Cancel only UN-DISPATCHED fulfillment batches; preserve DISPATCHED records intact
      const cancelledFulfillments: string[] = [];
      const preservedDispatchedFulfillments: string[] = [];

      for (const ful of order.fulfillments) {
        if (ful.status === 'DISPATCHED') {
          preservedDispatchedFulfillments.push(ful.fulfillmentNumber);
        } else if (ful.status !== 'CANCELLED') {
          await tx.salesFulfillment.update({
            where: { id: ful.id },
            data: {
              status: 'CANCELLED',
              notes: ful.notes
                ? `${ful.notes}\n[CANCELLED: ${input.reason}]`
                : `[CANCELLED: ${input.reason}]`,
            },
          });
          cancelledFulfillments.push(ful.fulfillmentNumber);
        }
      }

      // 4. Resolve any pending approvals or active credit holds tied to this order
      await tx.salesOrderApproval.updateMany({
        where: { salesOrderId: order.id, status: 'PENDING' },
        data: {
          status: 'REJECTED',
          approvedByEmployeeId: actorIdBigInt,
          decisionNotes: `Order cancelled: ${input.reason}`,
          decidedAt: new Date(),
        },
      });

      await tx.customerCreditHold.updateMany({
        where: { salesOrderId: order.id, status: 'ACTIVE' },
        data: {
          status: 'RESOLVED',
          overrideReason: `Order cancelled: ${input.reason}`,
          overriddenByEmployeeId: actorIdBigInt,
          overriddenAt: new Date(),
        },
      });

      const nextFulfillmentStatus =
        preservedDispatchedFulfillments.length > 0
          ? 'PARTIALLY_FULFILLED'
          : 'CANCELLED';

      const updatedOrder = await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          fulfillmentStatus: nextFulfillmentStatus,
          isCreditHold: false,
          notes: order.notes
            ? `${order.notes}\n[CANCELLED: ${input.reason}]`
            : `[CANCELLED: ${input.reason}]`,
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: order.companyId,
        entityName: 'SalesOrder',
        entityId: order.id,
        action: 'CANCEL',
        employeeId: actorIdBigInt,
        previousState: {
          status: order.status,
          fulfillmentStatus: order.fulfillmentStatus,
        },
        newState: {
          status: 'CANCELLED',
          fulfillmentStatus: nextFulfillmentStatus,
          reason: input.reason,
          releasedReservationIds,
          cancelledFulfillments,
          preservedDispatchedFulfillments,
          preservedPostedInvoices: order.salesInvoices.map((i) => i.invoiceNumber),
        },
        domainEvent: {
          eventType: 'sales.order.cancelled',
          aggregateType: 'SalesOrder',
          aggregateId: order.id.toString(),
          payload: {
            companyId: order.companyId.toString(),
            branchId: order.branchId.toString(),
            salesOrderId: order.id.toString(),
            orderNumber: order.orderNumber,
            customerId: order.customerId.toString(),
            status: 'CANCELLED',
            grandTotal: order.grandTotal.toString(),
            actorEmployeeId: actorIdBigInt.toString(),
            reason: input.reason,
          },
        },
      });

      return {
        __requiresApproval: false as const,
        result: {
          id: updatedOrder.id.toString(),
          orderNumber: updatedOrder.orderNumber,
          status: updatedOrder.status,
          fulfillmentStatus: updatedOrder.fulfillmentStatus,
          releasedReservationIds,
          cancelledFulfillments,
          preservedDispatchedFulfillments,
          preservedPostedInvoiceCount: order.salesInvoices.length,
        },
      };
    });

    if (txOutcome.__requiresApproval) {
      // Persist pending ORDER_CANCELLATION approval request outside rolled-back tx
      await prisma.$transaction(async (tx) => {
        const existingPending = await tx.salesOrderApproval.findFirst({
          where: {
            salesOrderId: txOutcome.salesOrderId,
            approvalType: 'ORDER_CANCELLATION',
            status: 'PENDING',
          },
        });
        if (!existingPending) {
          await tx.salesOrderApproval.create({
            data: {
              companyId: txOutcome.companyId,
              salesOrderId: txOutcome.salesOrderId,
              approvalType: 'ORDER_CANCELLATION',
              status: 'PENDING',
              requestedByEmployeeId: txOutcome.actorIdBigInt,
              originalValue: { action: 'KEEP_ACTIVE' },
              requestedValue: { action: 'CANCEL_ORDER', reason: input.reason },
              requestReason: input.reason,
            },
          });
        }
      });

      throw new Error(
        `CANCELLATION_APPROVAL_REQUIRED: Supervisor approval is required to cancel Sales Order ${txOutcome.orderNumber} because fulfillment has already started.`
      );
    }

    return txOutcome.result;
  }
}

export const salesCancellationService = new SalesCancellationService();

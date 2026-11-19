/**
 * Unified POS Checkout Orchestration Service
 * Feature: 016-sales-management (T029)
 * Coordinates operational POS checkout with Sales Management commercial orders,
 * immutable posted invoices, immediate GOODS_ISSUE inventory deductions,
 * payments, and compliance audit logs without duplicating POS inventory/session logic.
 */

import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { salesAuditService } from '@/modules/sales/services/sales-audit.service';
import { salesPolicyService } from '@/modules/sales/services/sales-policy.service';
import { posSalesService } from './pos-sales.service';
import type { POSCheckoutRequest } from '../schemas/pos.schema';

export class PosCheckoutService {
  /**
   * Executes an atomic counter checkout and guarantees a linked SalesOrder (COMPLETED),
   * SalesInvoiceAllocation, and SalesAuditLog record.
   */
  async checkout(
    input: POSCheckoutRequest,
    actorEmployeeId?: string,
    authOpts?: { enforceRbac?: boolean; authUserId?: string }
  ) {
    const result = await posSalesService.executeCheckout(input, actorEmployeeId, authOpts);

    // Ensure the commercial SalesOrder + SalesInvoiceAllocation link exists (even for non-replay)
    const invoiceId = BigInt(result.invoiceId);
    const isDeferredDelivery = Boolean(
      input.deliveryDetails &&
      input.deliveryDetails.deliveryMethod !== 'IMMEDIATE_SALE'
    );

    let customerIdForFulfillment: string | null = null;
    let branchIdForFulfillment: string | null = null;
    let companyIdForFulfillment: string | null = null;
    let warehouseIdForFulfillment: string | null = null;

    const linkedOrder = await prisma.$transaction(async (tx) => {
      const invoice = await tx.salesInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
        include: { lines: true, allocations: true },
      });

      companyIdForFulfillment = invoice.companyId.toString();
      branchIdForFulfillment = invoice.branchId.toString();
      warehouseIdForFulfillment = invoice.lines[0]?.warehouseId?.toString() || invoice.branchId.toString();

      if (invoice.salesOrderId) {
        const existingOrder = await tx.salesOrder.findUnique({
          where: { id: invoice.salesOrderId },
          select: { id: true, orderNumber: true },
        });
        if (existingOrder) {
          return {
            salesOrderId: existingOrder.id.toString(),
            salesOrderNumber: existingOrder.orderNumber,
          };
        }
      }

      // Resolve permanent Walk-in Customer (CUS-WALKIN) if POS checkout was anonymous
      let customerId = invoice.customerId;
      if (!customerId) {
        const { customerSettingsService } = await import(
          '@/modules/customers/services/customer-settings.service'
        );
        const walkIn = await customerSettingsService.ensureWalkinCustomer(invoice.companyId, tx);
        customerId = walkIn.id;
      }
      customerIdForFulfillment = customerId.toString();

      const policy = await salesPolicyService.resolveEffectivePolicy(
        {
          companyId: invoice.companyId,
          salesChannelId: invoice.salesChannelId ?? null,
          salesTypeCode: 'CASH',
        },
        tx
      );

      const seq = await documentSequenceService.generateDocumentNumber(
        {
          companyId: invoice.companyId.toString(),
          branchId: invoice.branchId.toString(),
          documentType: 'SALES_ORDER',
        },
        tx
      );

      const creatorEmpId = actorEmployeeId
        ? BigInt(actorEmployeeId)
        : invoice.cashierEmployeeId ??
          (await tx.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })).id;

      const order = await tx.salesOrder.create({
        data: {
          companyId: invoice.companyId,
          branchId: invoice.branchId,
          customerId,
          orderNumber: seq.documentNumber,
          orderDate: invoice.invoiceDate,
          status: 'COMPLETED',
          salesTypeId: policy.salesTypeId ? BigInt(policy.salesTypeId) : null,
          approvalStatus: 'NONE',
          paymentStatus: invoice.paymentStatus === 'PAID' ? 'PAID' : 'PARTIALLY_PAID',
          fulfillmentStatus: isDeferredDelivery ? 'PENDING' : 'FULFILLED',
          currencyId: invoice.currencyId,
          exchangeRate: invoice.exchangeRate,
          subtotal: invoice.subtotal,
          discountTotal: invoice.discountAmount,
          taxTotal: invoice.taxAmount,
          grandTotal: invoice.grandTotal,
          salesChannel: 'POS',
          salesChannelId: invoice.salesChannelId ?? null,
          notes: `Auto-generated from POS Invoice ${invoice.invoiceNumber}`,
          createdByEmployeeId: creatorEmpId,
          lines: {
            create: invoice.lines.map((il) => ({
              inventoryItemId: il.inventoryItemId,
              warehouseId: il.warehouseId,
              orderedQuantity: il.quantity,
              fulfilledQuantity: isDeferredDelivery ? 0 : il.quantity,
              reservedQuantity: isDeferredDelivery ? il.quantity : 0,
              invoicedQuantity: il.quantity,
              unitOfMeasureId: il.unitOfMeasureId,
              unitPrice: il.unitPrice,
              discountPercent: 0,
              taxRate: 0,
              lineTotal: il.lineTotal,
              priceListId: il.priceListId,
              priceListVersionId: il.priceListVersionId,
            })),
          },
        },
        include: { lines: true },
      });
              taxRate: 0,
              lineTotal: il.lineTotal,
              priceListId: il.priceListId,
              priceListVersionId: il.priceListVersionId,
            })),
          },
        },
        include: { lines: true },
      });

      // Link SalesInvoice -> SalesOrder (allowed by fn_prevent_posted_invoice_mutation)
      await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: { salesOrderId: order.id },
      });

      // Create SalesInvoiceAllocation linking each order line to invoice line
      if (invoice.allocations.length === 0) {
        for (let i = 0; i < invoice.lines.length; i++) {
          const il = invoice.lines[i];
          const ol = order.lines[i];
          if (ol) {
            await tx.salesInvoiceAllocation.create({
              data: {
                companyId: invoice.companyId,
                salesInvoiceId: invoice.id,
                salesInvoiceLineId: il.id,
                salesOrderId: order.id,
                salesOrderLineId: ol.id,
                allocatedQuantity: il.quantity,
                unitPriceSnapshot: il.unitPrice,
                lineTotalSnapshot: il.lineTotal,
              },
            });
          }
        }
      }

      await salesAuditService.recordInTx(tx, {
        companyId: invoice.companyId,
        entityName: 'sales_orders',
        entityId: order.id,
        action: 'CREATE',
        employeeId: creatorEmpId,
        newState: {
          orderNumber: order.orderNumber,
          status: 'COMPLETED',
          posInvoiceNumber: invoice.invoiceNumber,
          grandTotal: invoice.grandTotal.toString(),
        },
        domainEvent: {
          eventType: 'sales.order.confirmed',
          aggregateType: 'SalesOrder',
          aggregateId: order.id.toString(),
          timestamp: new Date().toISOString(),
          payload: {
            companyId: invoice.companyId.toString(),
            branchId: invoice.branchId.toString(),
            salesOrderId: order.id.toString(),
            orderNumber: order.orderNumber,
            customerId: customerId.toString(),
            status: 'COMPLETED',
            grandTotal: invoice.grandTotal.toString(),
            actorEmployeeId: creatorEmpId.toString(),
          },
        },
      });

      return {
        salesOrderId: order.id.toString(),
        salesOrderNumber: order.orderNumber,
      };
    });

    let fulfillmentLinkResult: any = null;
    if (isDeferredDelivery && input.deliveryDetails && companyIdForFulfillment && branchIdForFulfillment) {
      const { posFulfillmentLinkService } = await import('./pos-fulfillment-link.service');
      fulfillmentLinkResult = await posFulfillmentLinkService.createFulfillmentForOrder({
        salesOrderId: linkedOrder.salesOrderId,
        companyId: companyIdForFulfillment,
        branchId: branchIdForFulfillment,
        customerId: customerIdForFulfillment,
        warehouseId: warehouseIdForFulfillment || branchIdForFulfillment,
        deliveryDetails: input.deliveryDetails,
        reservationId: (result as any).reservationId,
        actorEmployeeId,
      });
    }

    return {
      ...result,
      salesOrderId: linkedOrder.salesOrderId,
      salesOrderNumber: linkedOrder.salesOrderNumber,
      fulfillmentId: fulfillmentLinkResult?.fulfillment?.id?.toString() ?? null,
      shipmentId: fulfillmentLinkResult?.shipment?.id?.toString() ?? null,
    };
  }

  async getReceiptPayload(companyId: string, invoiceId: string) {
    return posSalesService.getInvoiceReceipt(companyId, invoiceId);
  }
}

export const posCheckoutService = new PosCheckoutService();

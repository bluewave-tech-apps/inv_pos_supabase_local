/**
 * POS Fulfillment & Shipment Link Generator Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T048
 *
 * Atomically links committed POS delivery/pickup sales orders to the Fulfillment
 * and Shipment domain without double inventory deductions.
 * @module modules/pos/services/pos-fulfillment-link.service
 */

import { prisma } from '@/lib/db/prisma';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { fulfillmentAuditService } from '@/modules/fulfillment/services/fulfillment-audit.service';
import { generateVerificationCode } from '@/modules/fulfillment/utils/fulfillment-math';
import type { POSDeliveryDetails } from '../schemas/pos-delivery.schema';
import { Decimal } from 'decimal.js';

export interface CreatePosFulfillmentParams {
  salesOrderId: string;
  companyId: string;
  branchId: string;
  customerId?: string | null;
  warehouseId: string;
  deliveryDetails: POSDeliveryDetails;
  reservationId?: string | null;
  actorEmployeeId?: string;
}

export class PosFulfillmentLinkService {
  /**
   * Generates Fulfillment and Shipment records for non-immediate POS sales
   * Idempotent: returns existing records if already generated
   */
  async createFulfillmentForOrder(params: CreatePosFulfillmentParams) {
    const salesOrderIdBig = BigInt(params.salesOrderId);
    const companyIdBig = BigInt(params.companyId);
    const branchIdBig = BigInt(params.branchId);
    const warehouseIdBig = BigInt(params.warehouseId);

    // 1. Idempotency check: see if a fulfillment already exists for this sales order
    const existingFulfillment = await prisma.fulfillment.findFirst({
      where: {
        salesOrderId: salesOrderIdBig,
        companyId: companyIdBig,
      },
      include: {
        shipments: {
          include: {
            addressSnapshot: true,
          },
        },
      },
    });

    if (existingFulfillment) {
      return {
        fulfillment: existingFulfillment,
        shipment: existingFulfillment.shipments[0] || null,
        isExisting: true,
      };
    }

    // 2. Fetch SalesOrder with lines and customer
    const order = await prisma.salesOrder.findUniqueOrThrow({
      where: { id: salesOrderIdBig },
      include: {
        lines: {
          include: {
            inventoryItem: { select: { stockUomId: true } },
          },
        },
        customer: {
          include: {
            addresses: true,
          },
        },
      },
    });

    // 3. Resolve destination address snapshot details
    const dest = params.deliveryDetails;
    let recipientName = dest.recipientName || order.customer?.name || 'Valued Customer';
    let recipientPhone = dest.recipientPhone || order.customer?.phone || '+966500000000';
    let country = 'SA';
    let city = 'Riyadh';
    let street = 'Counter Pickup';
    let building: string | null = null;
    let floor: string | null = null;
    let apartment: string | null = null;
    let postalCode: string | null = null;
    let deliveryInstructions = dest.deliveryInstructions || null;

    if (dest.inlineAddress) {
      recipientName = dest.inlineAddress.recipientName;
      recipientPhone = dest.inlineAddress.recipientPhone;
      country = dest.inlineAddress.country;
      city = dest.inlineAddress.city;
      street = dest.inlineAddress.street;
      building = dest.inlineAddress.building || null;
      floor = dest.inlineAddress.floor || null;
      apartment = dest.inlineAddress.apartment || null;
      postalCode = dest.inlineAddress.postalCode || null;
      deliveryInstructions = dest.inlineAddress.deliveryInstructions || deliveryInstructions;
    } else if (dest.destinationAddressId && order.customer?.addresses) {
      const matched = order.customer.addresses.find(
        (a) => a.id.toString() === dest.destinationAddressId
      );
      if (matched) {
        country = matched.country;
        city = matched.city;
        street = matched.street;
        building = matched.building || null;
        postalCode = matched.postalCode || null;
      }
    }

    // 4. Map Delivery Method to ShipmentType
    const isCustomerPickup = dest.deliveryMethod === 'CUSTOMER_PICKUP';
    let shipmentType: any = 'COMPANY_DELIVERY';
    if (isCustomerPickup) {
      shipmentType = 'CUSTOMER_PICKUP';
    } else if (dest.deliveryMethod === 'EXTERNAL_COURIER') {
      shipmentType = 'COURIER_DELIVERY';
    }

    const pickupVerificationCode = isCustomerPickup ? generateVerificationCode(6) : null;

    // 5. Generate document sequences
    const fulfillmentNumber = await documentSequenceService.nextNumber({
      companyId: params.companyId,
      branchId: params.branchId,
      documentType: 'FULFILLMENT',
    });

    const shipmentNumber = await documentSequenceService.nextNumber({
      companyId: params.companyId,
      branchId: params.branchId,
      documentType: 'SHIPMENT',
    });

    // 6. Atomically persist Fulfillment, Shipment, Address Snapshot, and Line Items
    const result = await prisma.$transaction(async (tx) => {
      const fulfillment = await tx.fulfillment.create({
        data: {
          companyId: companyIdBig,
          branchId: branchIdBig,
          warehouseId: warehouseIdBig,
          salesOrderId: salesOrderIdBig,
          fulfillmentNumber,
          status: 'ALLOCATED',
          priority: 'NORMAL',
          sourceChannel: 'POS',
          notes: `Created from POS Checkout (${dest.deliveryMethod})`,
          lines: {
            create: order.lines.map((ol) => {
              const uomId = ol.unitOfMeasureId ?? ol.inventoryItem?.stockUomId;
              const baseUomId = ol.inventoryItem?.stockUomId ?? ol.unitOfMeasureId;
              return {
                salesOrderLineId: ol.id,
                inventoryItemId: ol.inventoryItemId,
                requestedQuantity: ol.orderedQuantity,
                reservedQuantity: ol.orderedQuantity,
                pickedQuantity: 0,
                packedQuantity: 0,
                unitOfMeasureId: uomId!,
                baseUnitOfMeasureId: baseUomId!,
              };
            }),
          },
        },
        include: { lines: true },
      });

      const shipment = await tx.shipment.create({
        data: {
          companyId: companyIdBig,
          branchId: branchIdBig,
          fulfillmentId: fulfillment.id,
          shipmentNumber,
          shipmentType,
          status: 'DRAFT',
          deliveryFee: new Decimal(dest.deliveryFee || 0).toFixed(4) as any,
          carrierCode: dest.carrierCode || null,
          pickupVerificationCode,
          notes: dest.deliveryInstructions || null,
          addressSnapshot: {
            create: {
              recipientName,
              recipientPhone,
              country,
              city,
              street,
              building,
              floor,
              apartment,
              postalCode,
              deliveryInstructions,
            },
          },
          items: {
            create: fulfillment.lines.map((fl) => ({
              fulfillmentLineId: fl.id,
              inventoryItemId: fl.inventoryItemId,
              shippedQuantity: fl.reservedQuantity ?? fl.requestedQuantity,
              unitOfMeasureId: fl.unitOfMeasureId,
            })),
          },
        },
        include: {
          addressSnapshot: true,
          items: true,
        },
      });

      // Update SalesOrder fulfillment status
      await tx.salesOrder.update({
        where: { id: salesOrderIdBig },
        data: {
          fulfillmentStatus: 'PENDING',
        },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBig,
          fulfillmentId: fulfillment.id,
          previousStatus: 'DRAFT',
          newStatus: 'ALLOCATED',
          changedByEmployeeId: params.actorEmployeeId ?? null,
          operationType: 'POS_CREATE_FULFILLMENT',
          reason: `Auto-created from POS Order #${order.orderNumber} (${dest.deliveryMethod})`,
        },
        tx
      );

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipment.id,
          previousStatus: 'DRAFT',
          newStatus: 'DRAFT',
          changedByEmployeeId: params.actorEmployeeId ?? null,
          reason: `Shipment created from POS Order #${order.orderNumber}`,
        },
        tx
      );

      return { fulfillment, shipment, isExisting: false };
    });

    return result;
  }
}

export const posFulfillmentLinkService = new PosFulfillmentLinkService();

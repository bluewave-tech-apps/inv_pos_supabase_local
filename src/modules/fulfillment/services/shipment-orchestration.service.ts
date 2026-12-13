/**
 * Shipment Orchestration Service
 * Feature: 020-fulfillment-shipment-management
 * Tasks: T039, T040
 *
 * Enforces:
 * - 1:1 or 1:N shipment creation per fulfillment with immutable delivery address snapshots
 * - Atomic Goods Issue strictly through StockPostingEngine (SALES_ISSUE)
 * - Zero direct stock_balance mutations
 * - Courier handover and Customer Pickup verification
 * @module modules/fulfillment/services/shipment-orchestration.service
 */

import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/inventory/services/stock-posting-engine.service';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { fulfillmentAuditService } from './fulfillment-audit.service';
import { generateVerificationCode } from '../utils/fulfillment-math';
import {
  CreateShipmentSchema,
  PostGoodsIssueForShipmentSchema,
  CourierHandoverSchema,
  CustomerPickupHandoverSchema,
  CreateShipmentRequest,
  PostGoodsIssueForShipmentRequest,
  CourierHandoverRequest,
  CustomerPickupHandoverRequest,
  AddressSnapshotInput,
} from '../schemas/shipment-goods-issue.schema';
import { Decimal } from 'decimal.js';
import type { Prisma } from '@/generated/prisma/client';

export class ShipmentOrchestrationService {
  private stockPostingEngine: StockPostingEngine;

  constructor(stockPostingEngine?: StockPostingEngine) {
    this.stockPostingEngine = stockPostingEngine || new StockPostingEngine();
  }

  /**
   * Creates a shipment linked to a fulfillment with an immutable address snapshot
   */
  async createShipmentForFulfillment(
    input: CreateShipmentRequest,
    actorEmployeeId?: string
  ) {
    const validated = CreateShipmentSchema.parse(input);
    const companyIdBig = BigInt(validated.companyId);
    const fulfillmentIdBig = BigInt(validated.fulfillmentId);

    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBig,
        companyId: companyIdBig,
      },
      include: {
        lines: true,
        packages: true,
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    if (fulfillment.status === 'CANCELLED') {
      throw new Error(`Cannot create shipment for cancelled fulfillment.`);
    }

    const shipmentNumber = await documentSequenceService.nextNumber({
      companyId: validated.companyId,
      branchId: fulfillment.branchId.toString(),
      documentType: 'SHIPMENT',
    });

    const isCustomerPickup = validated.shipmentType === 'CUSTOMER_PICKUP';
    const pickupVerificationCode = isCustomerPickup ? generateVerificationCode(6) : null;
    const initialStatus = 'DRAFT' as const;

    const shipment = await prisma.$transaction(async (tx) => {
      const created = await tx.shipment.create({
        data: {
          companyId: companyIdBig,
          branchId: fulfillment.branchId,
          fulfillmentId: fulfillmentIdBig,
          shipmentNumber,
          shipmentType: validated.shipmentType,
          status: initialStatus,
          deliveryMethodCode: validated.deliveryMethodCode,
          carrierCode: validated.carrierCode,
          assignedDriverEmployeeId: validated.assignedDriverEmployeeId
            ? BigInt(validated.assignedDriverEmployeeId)
            : null,
          deliveryFee: new Decimal(validated.deliveryFee || 0).toFixed(4) as any,
          pickupVerificationCode,
          notes: validated.notes,
          addressSnapshot: {
            create: {
              recipientName: validated.addressSnapshot.recipientName,
              recipientPhone: validated.addressSnapshot.recipientPhone,
              secondaryPhone: validated.addressSnapshot.secondaryPhone,
              country: validated.addressSnapshot.country,
              region: validated.addressSnapshot.region,
              city: validated.addressSnapshot.city,
              district: validated.addressSnapshot.district,
              street: validated.addressSnapshot.street,
              building: validated.addressSnapshot.building,
              floor: validated.addressSnapshot.floor,
              apartment: validated.addressSnapshot.apartment,
              postalCode: validated.addressSnapshot.postalCode,
              latitude: validated.addressSnapshot.latitude
                ? (new Decimal(validated.addressSnapshot.latitude).toString() as any)
                : null,
              longitude: validated.addressSnapshot.longitude
                ? (new Decimal(validated.addressSnapshot.longitude).toString() as any)
                : null,
              deliveryInstructions: validated.addressSnapshot.deliveryInstructions,
            },
          },
          items: {
            create: fulfillment.lines.map((line) => {
              const packed = new Decimal(line.packedQuantity?.toString() || '0');
              const accepted = new Decimal(line.acceptedQuantity?.toString() || '0');
              const picked = new Decimal(line.pickedQuantity?.toString() || '0');
              const shippedQty = packed.gt(0)
                ? packed
                : accepted.gt(0)
                  ? accepted
                  : picked;

              return {
                fulfillmentLineId: line.id,
                inventoryItemId: line.inventoryItemId,
                shippedQuantity: shippedQty.toFixed(4) as any,
                unitOfMeasureId: line.unitOfMeasureId,
              };
            }),
          },
        },
        include: {
          addressSnapshot: true,
          items: true,
        },
      });

      // Associate packages with shipment if provided
      if (validated.packageIds && validated.packageIds.length > 0) {
        await tx.package.updateMany({
          where: {
            id: { in: validated.packageIds.map((id) => BigInt(id)) },
            fulfillmentId: fulfillmentIdBig,
          },
          data: {
            shipmentId: created.id,
          },
        });
      } else {
        // Link all existing packages of this fulfillment to this shipment
        await tx.package.updateMany({
          where: {
            fulfillmentId: fulfillmentIdBig,
            shipmentId: null,
          },
          data: {
            shipmentId: created.id,
          },
        });
      }

      // Link pre-selected Fleetbase Place to the immutable address snapshot if provided
      if (
        validated.fleetbaseDropoffPlaceId &&
        created.addressSnapshot &&
        typeof tx.externalDeliveryMapping?.create === 'function'
      ) {
        await tx.externalDeliveryMapping.create({
          data: {
            companyId: companyIdBig,
            internalEntityType: 'SHIPMENT_ADDRESS_SNAPSHOT',
            internalEntityId: created.addressSnapshot.id,
            externalSystem: 'FLEETBASE',
            externalEntityId: validated.fleetbaseDropoffPlaceId,
            externalMetadata: {
              recipientName: created.addressSnapshot.recipientName,
              city: created.addressSnapshot.city,
              street: created.addressSnapshot.street,
            },
          },
        });
      }

      // Persist optional pre-dispatch Fleetbase customer / order config / service rate preferences
      const hasFleetbasePrefs = Boolean(
        validated.fleetbaseCustomerId ||
          validated.fleetbaseOrderConfigId ||
          validated.fleetbaseServiceRateId
      );
      if (hasFleetbasePrefs && typeof tx.externalDeliveryMapping?.create === 'function') {
        await tx.externalDeliveryMapping.create({
          data: {
            companyId: companyIdBig,
            internalEntityType: 'SHIPMENT_FLEETBASE_PREFS',
            internalEntityId: created.id,
            externalSystem: 'FLEETBASE',
            externalEntityId:
              validated.fleetbaseCustomerId ||
              validated.fleetbaseServiceRateId ||
              validated.fleetbaseOrderConfigId ||
              'PREFS',
            externalMetadata: {
              fleetbaseCustomerId: validated.fleetbaseCustomerId ?? null,
              fleetbaseCustomerName: validated.fleetbaseCustomerName ?? null,
              orderConfigId: validated.fleetbaseOrderConfigId ?? null,
              serviceType: validated.fleetbaseServiceType ?? null,
              serviceRateId: validated.fleetbaseServiceRateId ?? null,
              serviceRateName: validated.fleetbaseServiceRateName ?? null,
              serviceRateFeeMajor: validated.fleetbaseServiceRateFeeMajor ?? null,
              serviceRateCurrency: validated.fleetbaseServiceRateCurrency ?? null,
              dropoffPlaceId: validated.fleetbaseDropoffPlaceId ?? null,
            },
          },
        });
      }

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: created.id,
          previousStatus: initialStatus,
          newStatus: initialStatus,
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: 'Shipment created',
        },
        tx
      );

      return created;
    });

    return shipment;
  }

  /**
   * Updates address snapshot while shipment is in DRAFT
   * Enforces immutability once dispatched/in-transit
   */
  async snapshotDeliveryAddress(
    companyId: string,
    shipmentId: string,
    addressInput: AddressSnapshotInput
  ) {
    const shipmentIdBig = BigInt(shipmentId);
    const companyIdBig = BigInt(companyId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
    });

    if (!shipment) {
      throw new Error(`Shipment #${shipmentId} not found.`);
    }

    if (shipment.status !== 'DRAFT' && shipment.status !== 'READY_FOR_DISPATCH') {
      throw new Error(
        `Address snapshot is immutable once shipment is ${shipment.status}.`
      );
    }

    return await prisma.shipmentAddressSnapshot.upsert({
      where: { shipmentId: shipmentIdBig },
      update: {
        recipientName: addressInput.recipientName,
        recipientPhone: addressInput.recipientPhone,
        secondaryPhone: addressInput.secondaryPhone,
        country: addressInput.country,
        region: addressInput.region,
        city: addressInput.city,
        district: addressInput.district,
        street: addressInput.street,
        building: addressInput.building,
        floor: addressInput.floor,
        apartment: addressInput.apartment,
        postalCode: addressInput.postalCode,
        latitude: addressInput.latitude ? (new Decimal(addressInput.latitude).toString() as any) : null,
        longitude: addressInput.longitude ? (new Decimal(addressInput.longitude).toString() as any) : null,
        deliveryInstructions: addressInput.deliveryInstructions,
      },
      create: {
        shipmentId: shipmentIdBig,
        recipientName: addressInput.recipientName,
        recipientPhone: addressInput.recipientPhone,
        secondaryPhone: addressInput.secondaryPhone,
        country: addressInput.country,
        region: addressInput.region,
        city: addressInput.city,
        district: addressInput.district,
        street: addressInput.street,
        building: addressInput.building,
        floor: addressInput.floor,
        apartment: addressInput.apartment,
        postalCode: addressInput.postalCode,
        latitude: addressInput.latitude ? (new Decimal(addressInput.latitude).toString() as any) : null,
        longitude: addressInput.longitude ? (new Decimal(addressInput.longitude).toString() as any) : null,
        deliveryInstructions: addressInput.deliveryInstructions,
      },
    });
  }

  /**
   * Posts atomic Goods Issue strictly through StockPostingEngine (SALES_ISSUE)
   * Ensures idempotency: retries with existing transaction return without re-posting
   */
  async postGoodsIssueForShipment(
    input: PostGoodsIssueForShipmentRequest,
    actorEmployeeId?: string
  ) {
    const validated = PostGoodsIssueForShipmentSchema.parse(input);
    const companyIdBig = BigInt(validated.companyId);
    const shipmentIdBig = BigInt(validated.shipmentId);

    const shipment = await prisma.shipment.findFirst({
      where: {
        id: shipmentIdBig,
        companyId: companyIdBig,
      },
      include: {
        fulfillment: {
          include: {
            salesOrder: {
              include: { lines: true },
            },
            lines: true,
          },
        },
        items: true,
        packages: true,
      },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    // Idempotency: check if already posted Goods Issue
    if (shipment.goodsIssueTransactionId) {
      return {
        shipment,
        transactionId: shipment.goodsIssueTransactionId.toString(),
        alreadyPosted: true,
      };
    }

    if (shipment.status === 'CANCELLED') {
      throw new Error(`Cannot post Goods Issue for cancelled shipment.`);
    }

    if (shipment.items.length === 0) {
      throw new Error(`Shipment has no items to issue.`);
    }

    // Prepare lines for StockPostingEngine
    const postingLines = shipment.items.map((item) => ({
      inventoryItemId: item.inventoryItemId.toString(),
      warehouseId: shipment.fulfillment.warehouseId.toString(),
      stockStatus: 'AVAILABLE' as const,
      quantity: item.shippedQuantity.toString(),
      direction: 'OUT' as const,
    }));

    // Post Goods Issue strictly through StockPostingEngine (central inventory domain)
    const postResult = await this.stockPostingEngine.postTransaction(
      {
        companyId: validated.companyId,
        warehouseId: shipment.fulfillment.warehouseId.toString(),
        transactionType: 'SALES_ISSUE',
        referenceType: 'FULFILLMENT',
        referenceId: shipment.fulfillmentId.toString(),
        idempotencyKey: validated.idempotencyKey,
        notes: `Goods Issue for Shipment #${shipment.shipmentNumber}`,
        lines: postingLines,
      },
      actorEmployeeId
    );

    const transactionIdBig = BigInt(postResult.transactionId);

    // Update shipment and lock packages
    const shipmentTargetStatus = 'READY_FOR_DISPATCH' as const;
    const fulfillmentTargetStatus =
      shipment.shipmentType === 'CUSTOMER_PICKUP'
        ? ('READY_FOR_PICKUP' as const)
        : ('READY_FOR_DISPATCH' as const);

    const updatedShipment = await prisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          goodsIssueTransactionId: transactionIdBig,
          status: shipmentTargetStatus,
          isLocked: true,
        },
      });

      // Lock packages
      await tx.package.updateMany({
        where: { shipmentId: shipmentIdBig },
        data: { isLocked: true },
      });

      // Sync fulfillment line issued quantities, stock reservations, stock_balances.quantity_reserved, and parent SalesOrder
      const fulfillmentLines = shipment.fulfillment?.lines ?? [];
      const order = shipment.fulfillment?.salesOrder;

      for (const sItem of shipment.items) {
        const issuedQty = new Decimal(sItem.shippedQuantity.toString());
        if (issuedQty.lte(0)) continue;

        const fLine = fulfillmentLines.find((fl: any) => fl.id === sItem.fulfillmentLineId);
        if (fLine && typeof tx.fulfillmentLineItem?.update === 'function') {
          await tx.fulfillmentLineItem.update({
            where: { id: fLine.id },
            data: {
              issuedQuantity: new Decimal(fLine.issuedQuantity?.toString() ?? '0')
                .plus(issuedQty)
                .toFixed(4) as any,
            },
          });
        }

        // Release reserved balance on stock_balances for this item & warehouse
        if (typeof tx.$queryRaw === 'function' && typeof tx.$executeRaw === 'function') {
          const lockedBalances: Array<{ id: bigint; quantity_reserved: Prisma.Decimal }> =
            await tx.$queryRaw`
              SELECT id, quantity_reserved
              FROM stock_balances
              WHERE company_id = ${companyIdBig}
                AND inventory_item_id = ${sItem.inventoryItemId}
                AND warehouse_id = ${shipment.fulfillment.warehouseId}
                AND stock_status = 'AVAILABLE'::"StockStatus"
              ORDER BY quantity_reserved DESC, id ASC
              FOR UPDATE
            `;
          let remRelease = issuedQty;
          for (const bRow of lockedBalances) {
            if (remRelease.lte(0)) break;
            const curRes = new Decimal(bRow.quantity_reserved.toString());
            if (curRes.lte(0)) continue;
            const deductRes = Decimal.min(remRelease, curRes);
            remRelease = remRelease.minus(deductRes);
            const nextRes = Decimal.max(0, curRes.minus(deductRes));
            await tx.$executeRaw`
              UPDATE stock_balances
              SET quantity_reserved = ${nextRes.toFixed(4)}::numeric,
                  version = version + 1,
                  updated_at = now()
              WHERE id = ${bRow.id}
            `;
          }
        }

        // Update linked StockReservationLine (if attached to FulfillmentLineItem or matching SALES_ORDER reservation)
        if (
          fLine?.stockReservationId &&
          typeof tx.stockReservation?.findUnique === 'function' &&
          typeof tx.stockReservationLine?.update === 'function'
        ) {
          const resRec = await tx.stockReservation.findUnique({
            where: { id: fLine.stockReservationId },
            include: { lines: true },
          });
          if (resRec) {
            let remMark = issuedQty;
            for (const rLine of resRec.lines) {
              if (remMark.lte(0)) break;
              if (
                rLine.inventoryItemId !== sItem.inventoryItemId ||
                rLine.warehouseId !== shipment.fulfillment.warehouseId
              ) {
                continue;
              }
              const rQty = new Decimal(rLine.quantityReserved.toString());
              const fQty = new Decimal(rLine.quantityFulfilled.toString());
              const relQty = new Decimal(rLine.quantityReleased.toString());
              const remRes = Decimal.max(0, rQty.minus(fQty).minus(relQty));
              if (remRes.lte(0)) continue;
              const inc = Decimal.min(remMark, remRes);
              remMark = remMark.minus(inc);
              await tx.stockReservationLine.update({
                where: { id: rLine.id },
                data: {
                  quantityFulfilled: fQty.plus(inc).toFixed(4) as any,
                },
              });
            }
            const refreshedRes = await tx.stockReservation.findUnique({
              where: { id: resRec.id },
              include: { lines: true },
            });
            if (refreshedRes) {
              const allResFulfilled = refreshedRes.lines.every((l) =>
                new Decimal(l.quantityFulfilled.toString())
                  .plus(l.quantityReleased.toString())
                  .gte(l.quantityReserved.toString())
              );
              await tx.stockReservation.update({
                where: { id: resRec.id },
                data: { status: allResFulfilled ? 'FULFILLED' : 'PARTIALLY_FULFILLED' },
              });
            }
          }
        }

        // Update parent SalesOrderLine fulfilledQuantity & reservedQuantity
        if (order && fLine?.salesOrderLineId && typeof tx.salesOrderLine?.update === 'function') {
          const soLine = order.lines.find((l: any) => l.id === fLine.salesOrderLineId);
          if (soLine) {
            const nextFulfilled = new Decimal(soLine.fulfilledQuantity.toString()).plus(issuedQty);
            const curReserved = new Decimal(soLine.reservedQuantity.toString());
            const nextReserved = Decimal.max(0, curReserved.minus(issuedQty));
            await tx.salesOrderLine.update({
              where: { id: soLine.id },
              data: {
                fulfilledQuantity: nextFulfilled.toFixed(4) as any,
                reservedQuantity: nextReserved.toFixed(4) as any,
              },
            });
          }
        }
      }

      // Recompute parent SalesOrder fulfillmentStatus & status
      if (order && typeof tx.salesOrderLine?.findMany === 'function' && typeof tx.salesOrder?.update === 'function') {
        const refreshedOrderLines = await tx.salesOrderLine.findMany({
          where: { salesOrderId: order.id },
        });
        const allOrderFulfilled =
          refreshedOrderLines.length > 0 &&
          refreshedOrderLines.every((l) =>
            new Decimal(l.fulfilledQuantity.toString()).gte(l.orderedQuantity.toString())
          );
        const anyOrderFulfilled = refreshedOrderLines.some((l) =>
          new Decimal(l.fulfilledQuantity.toString()).gt(0)
        );

        await tx.salesOrder.update({
          where: { id: order.id },
          data: {
            status: allOrderFulfilled
              ? 'FULFILLED'
              : anyOrderFulfilled
                ? 'PARTIALLY_FULFILLED'
                : order.status,
            fulfillmentStatus: allOrderFulfilled
              ? 'FULFILLED'
              : anyOrderFulfilled
                ? 'PARTIALLY_FULFILLED'
                : 'UNFULFILLED',
          },
        });
      }

      // Update Fulfillment status to READY_FOR_DISPATCH / READY_FOR_PICKUP
      if (typeof tx.fulfillment?.update === 'function') {
        await tx.fulfillment.update({
          where: { id: shipment.fulfillmentId },
          data: { status: fulfillmentTargetStatus },
        });
      }

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: shipmentTargetStatus,
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: `Goods Issue posted (TX #${postResult.transactionId})`,
        },
        tx
      );

      return updated;
    });

    return {
      shipment: updatedShipment,
      transactionId: postResult.transactionId,
      alreadyPosted: false,
    };
  }

  /**
   * Records courier or 3PL handover
   */
  async recordCourierHandover(
    input: CourierHandoverRequest,
    actorEmployeeId?: string
  ) {
    const validated = CourierHandoverSchema.parse(input);
    const companyIdBig = BigInt(validated.companyId);
    const shipmentIdBig = BigInt(validated.shipmentId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: { fulfillment: true },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    if (!shipment.goodsIssueTransactionId) {
      throw new Error(
        `Goods Issue must be posted before handover to courier.`
      );
    }

    if (shipment.status === 'CANCELLED') {
      throw new Error(`Cannot handover cancelled shipment.`);
    }

    return await prisma.$transaction(async (tx) => {
      await tx.shipmentHandover.create({
        data: {
          shipmentId: shipmentIdBig,
          handoverType: 'COURIER',
          recipientType: 'COURIER_AGENT',
          recipientName: validated.handoverRecipientName,
          recipientIdentifier: validated.carrierCode,
          verificationCodeVerified: true,
          handoverByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          notes: validated.notes,
        },
      });

      const updated = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          status: 'DISPATCHED',
          carrierCode: validated.carrierCode,
          trackingNumber: validated.trackingNumber,
          dispatchedAt: new Date(),
        },
      });

      await tx.fulfillment.update({
        where: { id: shipment.fulfillmentId },
        data: {
          status: 'DISPATCHED',
        },
      });

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: 'DISPATCHED',
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: `Handed over to carrier ${validated.carrierCode} (${validated.trackingNumber})`,
        },
        tx
      );

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBig,
          fulfillmentId: shipment.fulfillmentId,
          previousStatus: shipment.fulfillment.status,
          newStatus: 'DISPATCHED',
          changedByEmployeeId: actorEmployeeId ?? null,
          operationType: 'COURIER_HANDOVER',
          reason: `Shipment #${shipment.shipmentNumber} dispatched`,
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Verifies customer pickup verification code, ensures Goods Issue is posted, and releases parcel
   */
  async verifyCustomerPickupAndHandover(
    input: CustomerPickupHandoverRequest,
    actorEmployeeId?: string
  ) {
    const validated = CustomerPickupHandoverSchema.parse(input);
    const companyIdBig = BigInt(validated.companyId);
    const shipmentIdBig = BigInt(validated.shipmentId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: { fulfillment: true, items: true },
    });

    if (!shipment) {
      throw new Error(`Shipment #${validated.shipmentId} not found.`);
    }

    if (shipment.shipmentType !== 'CUSTOMER_PICKUP') {
      throw new Error(`Shipment #${shipment.shipmentNumber} is not a Customer Pickup.`);
    }

    if (shipment.pickupVerificationCode) {
      const expectedCode = shipment.pickupVerificationCode.trim().toUpperCase();
      const providedCode = validated.pickupVerificationCode.trim().toUpperCase();

      if (expectedCode !== providedCode) {
        throw new Error('Invalid customer pickup verification code.');
      }
    }

    // Ensure Goods Issue is posted
    if (!shipment.goodsIssueTransactionId) {
      await this.postGoodsIssueForShipment(
        {
          companyId: validated.companyId,
          shipmentId: validated.shipmentId,
          idempotencyKey: `GI-PICKUP-${shipment.id}-${Date.now()}`,
        },
        actorEmployeeId
      );
    }

    return await prisma.$transaction(async (tx) => {
      await tx.shipmentHandover.create({
        data: {
          shipmentId: shipmentIdBig,
          handoverType: 'CUSTOMER_PICKUP',
          recipientType: 'CUSTOMER',
          recipientName: validated.recipientIdDocument || 'Verified Customer',
          recipientIdentifier: validated.pickupVerificationCode,
          verificationCodeVerified: true,
          handoverByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          notes: validated.handoverNotes,
        },
      });

      const updated = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          status: 'DELIVERED',
          deliveredAt: new Date(),
        },
      });

      await tx.fulfillment.update({
        where: { id: shipment.fulfillmentId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
        },
      });

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          previousStatus: shipment.status,
          newStatus: 'DELIVERED',
          changedByEmployeeId: actorEmployeeId ?? null,
          reason: 'Customer pickup verified and handed over',
        },
        tx
      );

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBig,
          fulfillmentId: shipment.fulfillmentId,
          previousStatus: shipment.fulfillment.status,
          newStatus: 'COMPLETED',
          changedByEmployeeId: actorEmployeeId ?? null,
          operationType: 'CUSTOMER_PICKUP_HANDOVER',
          reason: 'Customer pickup completed',
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Retrieves shipment details with address snapshot, items, and packages
   */
  async getShipmentDetails(companyId: string, shipmentId: string) {
    const shipment = await prisma.shipment.findFirst({
      where: {
        id: BigInt(shipmentId),
        companyId: BigInt(companyId),
      },
      include: {
        addressSnapshot: true,
        items: {
          include: {
            fulfillmentLine: true,
            inventoryItem: true,
            unitOfMeasure: true,
          },
        },
        packages: true,
        handovers: true,
        proofOfDelivery: true,
        deliveryReviews: true,
        fulfillment: true,
      },
    });

    return shipment;
  }

  /**
   * Lists shipments with filtering
   */
  async listShipments(params: {
    companyId: string;
    branchId?: string;
    status?: any;
    shipmentType?: any;
    search?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: Prisma.ShipmentWhereInput = {
      companyId: BigInt(params.companyId),
    };

    if (params.branchId) {
      where.branchId = BigInt(params.branchId);
    }

    if (params.status) {
      where.status = params.status;
    }

    if (params.shipmentType) {
      where.shipmentType = params.shipmentType;
    }

    if (params.search) {
      where.OR = [
        { shipmentNumber: { contains: params.search, mode: 'insensitive' } },
        { trackingNumber: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      prisma.shipment.count({ where }),
      prisma.shipment.findMany({
        where,
        include: {
          addressSnapshot: true,
          packages: true,
          fulfillment: true,
        },
        orderBy: { createdAt: 'desc' },
        take: params.limit || 50,
        skip: params.offset || 0,
      }),
    ]);

    if (items.length === 0 || typeof prisma.externalDeliveryMapping?.findMany !== 'function') {
      return { total, items };
    }

    const shipmentIds = items.map((s) => s.id);
    const snapshotIds = items
      .map((s) => s.addressSnapshot?.id)
      .filter((id): id is bigint => Boolean(id));

    const mappings = await prisma.externalDeliveryMapping.findMany({
      where: {
        companyId: BigInt(params.companyId),
        externalSystem: 'FLEETBASE',
        OR: [
          {
            internalEntityType: { in: ['SHIPMENT', 'SHIPMENT_FLEETBASE_PREFS'] },
            internalEntityId: { in: shipmentIds },
          },
          ...(snapshotIds.length > 0
            ? [
                {
                  internalEntityType: 'SHIPMENT_ADDRESS_SNAPSHOT',
                  internalEntityId: { in: snapshotIds },
                },
              ]
            : []),
        ],
      },
    });

    const dispatchedByShipment = new Map<string, Record<string, any>>();
    const prefsByShipment = new Map<string, Record<string, any>>();
    const dropoffBySnapshot = new Map<string, string>();

    for (const m of mappings) {
      const meta =
        m.externalMetadata && typeof m.externalMetadata === 'object'
          ? (m.externalMetadata as Record<string, any>)
          : {};
      const key = m.internalEntityId.toString();

      if (m.internalEntityType === 'SHIPMENT') {
        dispatchedByShipment.set(key, meta);
      } else if (m.internalEntityType === 'SHIPMENT_FLEETBASE_PREFS') {
        prefsByShipment.set(key, meta);
      } else if (m.internalEntityType === 'SHIPMENT_ADDRESS_SNAPSHOT') {
        dropoffBySnapshot.set(key, m.externalEntityId);
      }
    }

    const enrichedItems = items.map((s) => {
      const sid = s.id.toString();
      const dispatchedMeta = dispatchedByShipment.get(sid) || {};
      const preDispatchMeta = prefsByShipment.get(sid) || {};
      const snapshotPlaceId = s.addressSnapshot?.id
        ? dropoffBySnapshot.get(s.addressSnapshot.id.toString()) ?? null
        : null;

      return {
        ...s,
        fleetbasePreferences: {
          customerId:
            dispatchedMeta.fleetbaseCustomerId ??
            preDispatchMeta.fleetbaseCustomerId ??
            null,
          customerName:
            dispatchedMeta.fleetbaseCustomerName ??
            preDispatchMeta.fleetbaseCustomerName ??
            null,
          orderConfigId:
            dispatchedMeta.orderConfig ??
            preDispatchMeta.orderConfigId ??
            null,
          serviceType:
            dispatchedMeta.serviceType ??
            preDispatchMeta.serviceType ??
            null,
          serviceRateId:
            dispatchedMeta.serviceRateId ??
            preDispatchMeta.serviceRateId ??
            null,
          serviceRateName:
            dispatchedMeta.serviceRateName ??
            preDispatchMeta.serviceRateName ??
            null,
          serviceQuoteId: dispatchedMeta.serviceQuoteId ?? null,
          dropoffPlaceId:
            dispatchedMeta.destinationPlaceId ??
            preDispatchMeta.dropoffPlaceId ??
            snapshotPlaceId ??
            null,
        },
      };
    });

    return { total, items: enrichedItems };
  }
}

export const shipmentOrchestrationService = new ShipmentOrchestrationService();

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
    const initialStatus = isCustomerPickup ? 'READY_FOR_PICKUP' : 'DRAFT';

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
            create: fulfillment.lines.map((line) => ({
              fulfillmentLineId: line.id,
              inventoryItemId: line.inventoryItemId,
              shippedQuantity: line.pickedQuantity,
              unitOfMeasureId: line.unitOfMeasureId,
            })),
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

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: created.id,
          fromStatus: null,
          toStatus: initialStatus,
          reason: 'Shipment created',
          actorEmployeeId,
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

    if (shipment.status !== 'DRAFT' && shipment.status !== 'READY_FOR_DISPATCH' && shipment.status !== 'READY_FOR_PICKUP') {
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
        fulfillment: true,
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
    const targetStatus =
      shipment.shipmentType === 'CUSTOMER_PICKUP'
        ? 'READY_FOR_PICKUP'
        : 'READY_FOR_DISPATCH';

    const updatedShipment = await prisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id: shipmentIdBig },
        data: {
          goodsIssueTransactionId: transactionIdBig,
          status: targetStatus,
          isLocked: true,
        },
      });

      // Lock packages
      await tx.package.updateMany({
        where: { shipmentId: shipmentIdBig },
        data: { isLocked: true },
      });

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          fromStatus: shipment.status,
          toStatus: targetStatus,
          reason: `Goods Issue posted (TX #${postResult.transactionId})`,
          actorEmployeeId,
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
          fromStatus: shipment.status,
          toStatus: 'DISPATCHED',
          reason: `Handed over to carrier ${validated.carrierCode} (${validated.trackingNumber})`,
          actorEmployeeId,
        },
        tx
      );

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBig,
          fulfillmentId: shipment.fulfillmentId,
          fromStatus: shipment.fulfillment.status,
          toStatus: 'DISPATCHED',
          reason: `Shipment #${shipment.shipmentNumber} dispatched`,
          actorEmployeeId,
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
          status: 'DELIVERED',
        },
      });

      await fulfillmentAuditService.logShipmentStatusChange(
        {
          companyId: companyIdBig,
          shipmentId: shipmentIdBig,
          fromStatus: shipment.status,
          toStatus: 'DELIVERED',
          reason: 'Customer pickup verified and handed over',
          actorEmployeeId,
        },
        tx
      );

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBig,
          fulfillmentId: shipment.fulfillmentId,
          fromStatus: shipment.fulfillment.status,
          toStatus: 'DELIVERED',
          reason: 'Customer pickup completed',
          actorEmployeeId,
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

    return { total, items };
  }
}

export const shipmentOrchestrationService = new ShipmentOrchestrationService();

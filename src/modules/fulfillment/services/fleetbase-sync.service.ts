/**
 * Shared Fleetbase Order Reconciliation & Synchronization Service
 * Feature: 020-fulfillment-shipment-management
 *
 * Reconciles Fleetbase order state (from both inbound webhooks and API polling/sync)
 * into local Shipment & Fulfillment records idempotently with:
 * - Tracking code extraction & backfill
 * - FulfillmentConfiguration.requireDeliveryReview enforcement
 * - Safe multi-shipment Fulfillment completion
 * - Immutable audit history & ZERO stock mutations
 * @module modules/fulfillment/services/fleetbase-sync.service
 */

import { prisma } from '@/lib/db/prisma';
import type { ShipmentStatus } from '@/generated/prisma/client';
import type { FleetbaseSyncResultDTO } from '../schemas/fleetbase-integration.schema';
import { fleetbaseClientService } from './fleetbase-client.service';
import { fulfillmentAuditService } from './fulfillment-audit.service';
import {
  extractFleetbaseTrackingCode,
  extractFleetbaseTrackingStatusCode,
  mapFleetbaseStatusToShipmentStatus,
} from '../utils/fleetbase-status';

export interface ReconcileOrderParams {
  companyId: bigint;
  shipment: any;
  fleetbaseOrder: Record<string, any>;
  webhookEvent?: string | null;
  externalEventId?: string | null;
  source: 'WEBHOOK' | 'API_SYNC';
}

export interface ReconcileOrderResult {
  updated: boolean;
  statusChanged: boolean;
  completed: boolean;
  trackingBackfilled: boolean;
  previousStatus: ShipmentStatus;
  mappedStatus: ShipmentStatus | null;
  trackingNumber: string | null;
  fleetbaseOrderId: string | null;
}

function getOrderMetaField(order: Record<string, any>, key: string): string | null {
  const meta = order?.meta;
  if (!meta || Array.isArray(meta) || typeof meta !== 'object') {
    return null;
  }
  const value = meta[key];
  if (value === undefined || value === null) return null;
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

export class FleetbaseSyncService {
  /**
   * Resolves whether manager Delivery Review is required before marking DELIVERED
   */
  private async resolveRequireDeliveryReview(
    companyId: bigint,
    shipment: any
  ): Promise<boolean> {
    if (typeof prisma.fulfillmentConfiguration?.findFirst !== 'function') {
      return false;
    }

    const orClauses: Array<Record<string, any>> = [{ warehouseId: null, branchId: null }];
    if (shipment.fulfillment?.warehouseId != null) {
      orClauses.unshift({ warehouseId: shipment.fulfillment.warehouseId });
    }
    if (shipment.branchId != null) {
      orClauses.unshift({ branchId: shipment.branchId });
    }

    const config = await prisma.fulfillmentConfiguration.findFirst({
      where: {
        companyId,
        OR: orClauses,
      },
      orderBy: { id: 'desc' },
    });

    return Boolean(config?.requireDeliveryReview);
  }

  /**
   * Reconciles a single Fleetbase order snapshot or webhook payload into the local Shipment & Fulfillment.
   * Idempotent and strictly free of stock balance side effects.
   */
  async reconcileOrderToShipment(params: ReconcileOrderParams): Promise<ReconcileOrderResult> {
    const { companyId, shipment, fleetbaseOrder, webhookEvent, externalEventId, source } = params;

    const extractedOrderId: string | null =
      (typeof fleetbaseOrder?.id === 'string' && fleetbaseOrder.id.trim()) ||
      shipment.fleetbaseOrderId ||
      null;

    const extractedTracking = extractFleetbaseTrackingCode(fleetbaseOrder);
    const trackingNumber = extractedTracking || shipment.trackingNumber || null;

    const requireDeliveryReview = await this.resolveRequireDeliveryReview(companyId, shipment);

    const nextStatus = mapFleetbaseStatusToShipmentStatus({
      fleetbaseStatus: fleetbaseOrder?.status ?? null,
      trackingStatusCode: extractFleetbaseTrackingStatusCode(fleetbaseOrder),
      webhookEvent: webhookEvent ?? null,
      currentStatus: shipment.status,
      requireDeliveryReview,
    });

    const statusChanged = Boolean(nextStatus && nextStatus !== shipment.status);
    const trackingChanged = Boolean(
      extractedTracking && extractedTracking !== shipment.trackingNumber
    );
    const orderIdLinked = Boolean(
      extractedOrderId && extractedOrderId !== shipment.fleetbaseOrderId
    );
    const carrierNeedsFill = !shipment.carrierCode;

    if (!statusChanged && !trackingChanged && !orderIdLinked) {
      return {
        updated: false,
        statusChanged: false,
        completed: false,
        trackingBackfilled: false,
        previousStatus: shipment.status,
        mappedStatus: null,
        trackingNumber: shipment.trackingNumber ?? null,
        fleetbaseOrderId: shipment.fleetbaseOrderId ?? null,
      };
    }

    const driverObj = fleetbaseOrder?.driver_assigned || fleetbaseOrder?.driver || null;
    const auditReason =
      source === 'WEBHOOK' && webhookEvent
        ? webhookEvent === 'order.driver_assigned' && driverObj?.name
          ? `Driver assigned via Fleetbase: ${driverObj.name}`
          : `Fleetbase event: ${webhookEvent}`
        : `Synced from Fleetbase order ${extractedOrderId || ''} (status: ${fleetbaseOrder?.status || nextStatus || 'updated'})`.trim();

    let completedFulfillment = false;

    await prisma.$transaction(async (tx) => {
      const updateData: Record<string, any> = {};

      if (statusChanged && nextStatus) {
        updateData.status = nextStatus;
        if (nextStatus === 'DELIVERED') {
          updateData.deliveredAt = shipment.deliveredAt ?? new Date();
        }
        if ((nextStatus === 'DISPATCHED' || nextStatus === 'IN_TRANSIT') && !shipment.dispatchedAt) {
          updateData.dispatchedAt = new Date();
        }
      }

      if (trackingChanged && extractedTracking) {
        updateData.trackingNumber = extractedTracking;
      }

      if (orderIdLinked && extractedOrderId) {
        updateData.fleetbaseOrderId = extractedOrderId;
      }

      if (carrierNeedsFill) {
        updateData.carrierCode = 'FLEETBASE';
      }

      await tx.shipment.update({
        where: { id: shipment.id },
        data: updateData,
      });

      if (statusChanged && nextStatus === 'DELIVERED' && shipment.fulfillmentId != null) {
        let allSiblingsDelivered = true;

        if (typeof tx.shipment?.findMany === 'function') {
          const nonCancelledSiblings = await tx.shipment.findMany({
            where: {
              fulfillmentId: shipment.fulfillmentId,
              status: { not: 'CANCELLED' },
            },
            select: { id: true, status: true },
          });

          if (Array.isArray(nonCancelledSiblings) && nonCancelledSiblings.length > 0) {
            allSiblingsDelivered = nonCancelledSiblings.every(
              (s: any) => s.id === shipment.id || s.status === 'DELIVERED'
            );
          }
        }

        if (allSiblingsDelivered && shipment.fulfillment?.status !== 'COMPLETED') {
          await tx.fulfillment.update({
            where: { id: shipment.fulfillmentId },
            data: {
              status: 'COMPLETED',
              completedAt: new Date(),
            },
          });
          completedFulfillment = true;

          if (
            typeof tx.fulfillmentStatusHistory?.create === 'function' &&
            shipment.fulfillment?.status
          ) {
            await fulfillmentAuditService.logFulfillmentStatusChange(
              {
                companyId,
                fulfillmentId: shipment.fulfillmentId,
                previousStatus: shipment.fulfillment.status,
                newStatus: 'COMPLETED',
                operationType:
                  source === 'WEBHOOK' ? 'FLEETBASE_WEBHOOK_DELIVERED' : 'FLEETBASE_SYNC_DELIVERED',
                reason: `Completed via Fleetbase delivery for shipment ${shipment.shipmentNumber || shipment.id}`,
              },
              tx
            );
          }
        }
      } else if (
        statusChanged &&
        (nextStatus === 'DISPATCHED' || nextStatus === 'IN_TRANSIT') &&
        shipment.fulfillment?.status === 'READY_FOR_DISPATCH' &&
        shipment.fulfillmentId != null
      ) {
        await tx.fulfillment.update({
          where: { id: shipment.fulfillmentId },
          data: { status: 'DISPATCHED' },
        });

        if (typeof tx.fulfillmentStatusHistory?.create === 'function') {
          await fulfillmentAuditService.logFulfillmentStatusChange(
            {
              companyId,
              fulfillmentId: shipment.fulfillmentId,
              previousStatus: 'READY_FOR_DISPATCH',
              newStatus: 'DISPATCHED',
              operationType:
                source === 'WEBHOOK'
                  ? 'FLEETBASE_WEBHOOK_DISPATCHED'
                  : 'FLEETBASE_SYNC_DISPATCHED',
              reason: `Dispatched via Fleetbase for shipment ${shipment.shipmentNumber || shipment.id}`,
            },
            tx
          );
        }
      }

      if (statusChanged && nextStatus) {
        await fulfillmentAuditService.logShipmentStatusChange(
          {
            companyId,
            shipmentId: shipment.id,
            previousStatus: shipment.status,
            newStatus: nextStatus,
            externalEventId: externalEventId ?? null,
            reason: auditReason,
          },
          tx
        );
      }
    });

    return {
      updated: true,
      statusChanged,
      completed: completedFulfillment || (statusChanged && nextStatus === 'DELIVERED'),
      trackingBackfilled: trackingChanged && !shipment.trackingNumber,
      previousStatus: shipment.status,
      mappedStatus: nextStatus,
      trackingNumber,
      fleetbaseOrderId: extractedOrderId,
    };
  }

  /**
   * Synchronizes a single shipment against Fleetbase API and returns the updated shipment + order snapshot
   */
  async syncSingleShipmentFromFleetbase(companyId: string, shipmentId: string) {
    const companyIdBig = BigInt(companyId);
    const shipmentIdBig = BigInt(shipmentId);

    const shipment = await prisma.shipment.findFirst({
      where: { id: shipmentIdBig, companyId: companyIdBig },
      include: {
        fulfillment: true,
        addressSnapshot: true,
      },
    });

    if (!shipment) {
      throw new Error(`Shipment #${shipmentId} not found.`);
    }

    let fleetbaseOrder: Record<string, any> | null = null;

    if (shipment.fleetbaseOrderId) {
      fleetbaseOrder = await fleetbaseClientService.getOrder(shipment.fleetbaseOrderId);
    } else if (shipment.carrierCode === 'FLEETBASE') {
      const orders = await fleetbaseClientService.listRawOrders({ limit: 100 });
      fleetbaseOrder =
        orders.find((ord) => {
          const metaShipmentId = getOrderMetaField(ord, 'shipmentId');
          const metaShipmentNumber = getOrderMetaField(ord, 'shipmentNumber');
          return (
            metaShipmentId === shipment.id.toString() ||
            metaShipmentNumber === shipment.shipmentNumber
          );
        }) || null;
    }

    if (!fleetbaseOrder) {
      return {
        shipment,
        fleetbaseOrder: null,
        reconcileResult: {
          updated: false,
          statusChanged: false,
          completed: false,
          trackingBackfilled: false,
          previousStatus: shipment.status,
          mappedStatus: null,
          trackingNumber: shipment.trackingNumber ?? null,
          fleetbaseOrderId: shipment.fleetbaseOrderId ?? null,
        } satisfies ReconcileOrderResult,
      };
    }

    const reconcileResult = await this.reconcileOrderToShipment({
      companyId: companyIdBig,
      shipment,
      fleetbaseOrder,
      source: 'API_SYNC',
    });

    const refreshed = reconcileResult.updated
      ? await prisma.shipment.findFirst({
          where: { id: shipmentIdBig, companyId: companyIdBig },
          include: {
            fulfillment: true,
            addressSnapshot: true,
          },
        })
      : shipment;

    return {
      shipment: refreshed ?? shipment,
      fleetbaseOrder,
      reconcileResult,
    };
  }

  /**
   * Reconciles all active or un-linked Fleetbase shipments for a company against Fleetbase API.
   * Performs batch fetch first and falls back to individual getOrder() only when needed.
   */
  async syncCompanyShipmentsFromFleetbase(
    companyId: string,
    options?: { shipmentIds?: string[] }
  ): Promise<FleetbaseSyncResultDTO> {
    const companyIdBig = BigInt(companyId);
    const errors: string[] = [];

    const where: Record<string, any> = {
      companyId: companyIdBig,
    };

    if (options?.shipmentIds && options.shipmentIds.length > 0) {
      where.id = { in: options.shipmentIds.map((id) => BigInt(id)) };
    } else {
      where.AND = [
        {
          OR: [{ fleetbaseOrderId: { not: null } }, { carrierCode: 'FLEETBASE' }],
        },
        {
          OR: [
            {
              status: {
                in: ['READY_FOR_DISPATCH', 'PENDING_PROVIDER', 'DISPATCHED', 'IN_TRANSIT'],
              },
            },
            { trackingNumber: null },
          ],
        },
      ];
    }

    const candidates = await prisma.shipment.findMany({
      where,
      include: {
        fulfillment: true,
      },
    });

    if (candidates.length === 0) {
      return {
        checkedCount: 0,
        updatedCount: 0,
        completedCount: 0,
        backfilledTrackingCount: 0,
        errors: [],
        syncedAt: new Date().toISOString(),
      };
    }

    const rawOrders = await fleetbaseClientService.listRawOrders({ limit: 100 });
    const byOrderId = new Map<string, Record<string, any>>();
    const byMetaShipmentId = new Map<string, Record<string, any>>();
    const byMetaShipmentNumber = new Map<string, Record<string, any>>();

    for (const ord of rawOrders) {
      if (ord.id) {
        byOrderId.set(ord.id, ord);
      }
      const metaShipmentId = getOrderMetaField(ord, 'shipmentId');
      if (metaShipmentId) {
        byMetaShipmentId.set(metaShipmentId, ord);
      }
      const metaShipmentNumber = getOrderMetaField(ord, 'shipmentNumber');
      if (metaShipmentNumber) {
        byMetaShipmentNumber.set(metaShipmentNumber, ord);
      }
    }

    let updatedCount = 0;
    let completedCount = 0;
    let backfilledTrackingCount = 0;

    for (const shipment of candidates) {
      try {
        let matchedOrder: Record<string, any> | null =
          (shipment.fleetbaseOrderId && byOrderId.get(shipment.fleetbaseOrderId)) ||
          byMetaShipmentId.get(shipment.id.toString()) ||
          byMetaShipmentNumber.get(shipment.shipmentNumber) ||
          null;

        if (!matchedOrder && shipment.fleetbaseOrderId) {
          try {
            matchedOrder = await fleetbaseClientService.getOrder(shipment.fleetbaseOrderId);
          } catch (fetchErr: any) {
            errors.push(
              `Shipment ${shipment.shipmentNumber} (${shipment.fleetbaseOrderId}): ${fetchErr?.message || 'Order fetch failed'}`
            );
            continue;
          }
        }

        if (!matchedOrder) {
          continue;
        }

        const res = await this.reconcileOrderToShipment({
          companyId: companyIdBig,
          shipment,
          fleetbaseOrder: matchedOrder,
          source: 'API_SYNC',
        });

        if (res.updated) updatedCount += 1;
        if (res.completed) completedCount += 1;
        if (res.trackingBackfilled) backfilledTrackingCount += 1;
      } catch (err: any) {
        errors.push(
          `Shipment ${shipment.shipmentNumber}: ${err?.message || 'Reconciliation error'}`
        );
      }
    }

    return {
      checkedCount: candidates.length,
      updatedCount,
      completedCount,
      backfilledTrackingCount,
      errors,
      syncedAt: new Date().toISOString(),
    };
  }
}

export const fleetbaseSyncService = new FleetbaseSyncService();

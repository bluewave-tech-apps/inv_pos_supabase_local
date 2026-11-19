/**
 * Fulfillment & Shipment Security and Operational Audit Service
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/services/fulfillment-audit.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import type { FulfillmentStatus, ShipmentStatus } from '../types/fulfillment.types';

export interface LogFulfillmentStatusParams {
  companyId: string | bigint;
  fulfillmentId: string | bigint;
  previousStatus: FulfillmentStatus;
  newStatus: FulfillmentStatus;
  changedByEmployeeId?: string | bigint | null;
  reason?: string | null;
  operationType: string;
  metadata?: Record<string, unknown> | null;
}

export interface LogShipmentStatusParams {
  companyId: string | bigint;
  shipmentId: string | bigint;
  previousStatus: ShipmentStatus;
  newStatus: ShipmentStatus;
  changedByEmployeeId?: string | bigint | null;
  externalEventId?: string | null;
  reason?: string | null;
}

export class FulfillmentAuditService {
  /**
   * Records a fulfillment lifecycle transition in fulfillment_status_histories
   */
  async logFulfillmentStatusChange(
    params: LogFulfillmentStatusParams,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    const client = tx ?? prisma;
    const db = client as unknown as {
      fulfillmentStatusHistory: {
        create: (args: unknown) => Promise<unknown>;
      };
    };

    await db.fulfillmentStatusHistory.create({
      data: {
        companyId: BigInt(params.companyId),
        fulfillmentId: BigInt(params.fulfillmentId),
        previousStatus: params.previousStatus,
        newStatus: params.newStatus,
        changedByEmployeeId: params.changedByEmployeeId
          ? BigInt(params.changedByEmployeeId)
          : null,
        reason: params.reason ?? null,
        operationType: params.operationType,
        metadata: (params.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  /**
   * Records a shipment lifecycle transition in shipment_status_histories
   */
  async logShipmentStatusChange(
    params: LogShipmentStatusParams,
    tx?: Prisma.TransactionClient
  ): Promise<void> {
    const client = tx ?? prisma;
    const db = client as unknown as {
      shipmentStatusHistory: {
        create: (args: unknown) => Promise<unknown>;
      };
    };

    await db.shipmentStatusHistory.create({
      data: {
        companyId: BigInt(params.companyId),
        shipmentId: BigInt(params.shipmentId),
        previousStatus: params.previousStatus,
        newStatus: params.newStatus,
        changedByEmployeeId: params.changedByEmployeeId
          ? BigInt(params.changedByEmployeeId)
          : null,
        externalEventId: params.externalEventId ?? null,
        reason: params.reason ?? null,
      },
    });
  }
}

export const fulfillmentAuditService = new FulfillmentAuditService();

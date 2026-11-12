/**
 * Transfer Stakeholder Notification & SLA Alert Service
 * Feature: 011-inventory-transfers (Phase 14: T081)
 */

import { transferEventsPublisher } from '../events/transfer-events.publisher';
import { transferReportingService } from './transfer-reporting.service';

export interface TransferNotificationAlert {
  recipientWarehouseId?: string;
  recipientEmployeeId?: string;
  subject: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  transferNumber: string;
}

export class TransferNotificationService {
  /**
   * Builds and dispatches a stakeholder notification when a shipment is dispatched
   * from the Source Warehouse toward the Destination Warehouse.
   */
  async notifyDestinationOfInboundShipment(params: {
    companyId: string | bigint;
    transferId: string | bigint;
    transferNumber: string;
    dispatchNumber: string;
    destinationWarehouseId: string | bigint;
    carrierName?: string | null;
    actorEmployeeId?: string | bigint | null;
  }): Promise<TransferNotificationAlert> {
    await transferEventsPublisher.publish({
      eventType: 'transfer.dispatched',
      companyId: params.companyId,
      transferId: params.transferId,
      transferNumber: params.transferNumber,
      actorEmployeeId: params.actorEmployeeId ?? null,
      data: {
        dispatchNumber: params.dispatchNumber,
        destinationWarehouseId: params.destinationWarehouseId.toString(),
        carrierName: params.carrierName ?? null,
      },
    });

    return {
      recipientWarehouseId: params.destinationWarehouseId.toString(),
      subject: `Inbound Shipment Dispatched: ${params.dispatchNumber} (${params.transferNumber})`,
      message: `Shipment ${params.dispatchNumber} is now in transit via ${
        params.carrierName || 'Internal Fleet'
      } and held in WH-TRANSIT-VIRTUAL pending destination receiving.`,
      severity: 'INFO',
      transferNumber: params.transferNumber,
    };
  }

  /**
   * Scans active in-transit transfers for SLA breaches and returns actionable alert objects.
   */
  async generateOverdueInTransitSlaAlerts(
    companyId: string | bigint
  ): Promise<TransferNotificationAlert[]> {
    const overdueRows = await transferReportingService.getInTransitAgingReport({
      companyId,
      onlyOverdue: true,
      canViewCost: true,
    });

    return overdueRows.map((row) => ({
      recipientWarehouseId: row.destinationWarehouseId,
      subject: `SLA OVERDUE: Transfer ${row.transferNumber} (${row.agingHours.toFixed(1)}h > ${row.slaHours}h)`,
      message: `${row.outstandingQuantityInTransit} units remain unreceived in WH-TRANSIT-VIRTUAL between ${row.sourceWarehouseName} and ${row.destinationWarehouseName}.`,
      severity: 'CRITICAL',
      transferNumber: row.transferNumber,
    }));
  }
}

export const transferNotificationService = new TransferNotificationService();


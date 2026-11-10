/**
 * Transactional Outbox Event Publishing Service for Phase 10 Commercial & Inventory Events
 * Publishes `sales.invoice.posted`, `payment.completed`, and `sales.return.posted` into `event_outbox`
 * Feature: 010-transactions-management (T079)
 */

import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';

export type TransactionDomainEventType =
  | 'sales.invoice.posted'
  | 'payment.completed'
  | 'sales.return.posted'
  | 'purchase.return.posted'
  | 'transfer.dispatched'
  | 'transfer.received';

export class TransactionEventsService {
  /**
   * Publish a transactional domain event into `event_outbox` within an optional ACID transaction
   */
  async publishDomainEvent(
    params: {
      eventType: TransactionDomainEventType;
      aggregateType: string;
      aggregateId: string;
      payload: Record<string, unknown>;
    },
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    return await client.eventOutbox.create({
      data: {
        eventType: params.eventType,
        aggregateType: params.aggregateType,
        aggregateId: params.aggregateId,
        payload: params.payload as Prisma.InputJsonValue,
        status: 'PENDING',
      },
    });
  }

  async publishSalesInvoicePosted(
    payload: {
      companyId: string;
      branchId: string;
      salesInvoiceId: string;
      invoiceNumber: string;
      grandTotal: string;
      inventoryTransactionId?: string | null;
    },
    tx?: Prisma.TransactionClient
  ) {
    return await this.publishDomainEvent(
      {
        eventType: 'sales.invoice.posted',
        aggregateType: 'SalesInvoice',
        aggregateId: payload.salesInvoiceId,
        payload,
      },
      tx
    );
  }

  async publishPaymentCompleted(
    payload: {
      companyId: string;
      branchId: string;
      paymentTransactionId: string;
      paymentNumber: string;
      paymentType: string;
      amount: string;
    },
    tx?: Prisma.TransactionClient
  ) {
    return await this.publishDomainEvent(
      {
        eventType: 'payment.completed',
        aggregateType: 'PaymentTransaction',
        aggregateId: payload.paymentTransactionId,
        payload,
      },
      tx
    );
  }

  async publishSalesReturnPosted(
    payload: {
      companyId: string;
      branchId: string;
      salesReturnId: string;
      returnNumber: string;
      totalRefundAmount: string;
      inventoryTransactionId?: string | null;
    },
    tx?: Prisma.TransactionClient
  ) {
    return await this.publishDomainEvent(
      {
        eventType: 'sales.return.posted',
        aggregateType: 'SalesReturn',
        aggregateId: payload.salesReturnId,
        payload,
      },
      tx
    );
  }
}

export const transactionEventsService = new TransactionEventsService();


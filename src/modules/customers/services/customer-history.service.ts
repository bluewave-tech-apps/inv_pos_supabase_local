/**
 * Cross-Module Customer Activity Timeline Service
 * Aggregates POS, Sales Orders, Invoices, Payments, Returns, Refunds,
 * Deliveries, Promotions, Coupons, Group Changes, Credit Changes, Notes, and Audit Logs.
 * Feature: 018-customer-management (T057)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type { CustomerTimelineEventDto } from '../types/customer.types';
import { CustomerDomainError } from './customer.service';

export class CustomerHistoryService {
  async getCustomerTimeline(
    companyId: string | bigint,
    customerId: string | bigint,
    options?: { limit?: number; category?: CustomerTimelineEventDto['category'] }
  ): Promise<CustomerTimelineEventDto[]> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const limit = Math.min(Math.max(options?.limit ?? 100, 1), 250);

    const customer = await prisma.customer.findFirst({
      where: { id: custId, companyId: cid },
      select: { id: true },
    });
    if (!customer) {
      throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
    }

    const perSourceTake = 40;

    const [
      orders,
      invoices,
      payments,
      returns,
      refunds,
      fulfillments,
      couponRedemptions,
      promoApps,
      groupHistory,
      creditHistory,
      notes,
      auditLogs,
    ] = await Promise.all([
      prisma.salesOrder.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          grandTotal: true,
          salesChannel: true,
          createdAt: true,
          createdByEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.salesInvoice.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        select: {
          id: true,
          invoiceNumber: true,
          salesChannel: true,
          status: true,
          paymentStatus: true,
          grandTotal: true,
          createdAt: true,
          cashierEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.paymentTransaction.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        select: {
          id: true,
          paymentNumber: true,
          paymentMethod: true,
          amount: true,
          status: true,
          createdAt: true,
          receivedByEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.salesReturn.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        select: {
          id: true,
          returnNumber: true,
          status: true,
          totalRefundAmount: true,
          createdAt: true,
        },
      }),
      prisma.refundRequest.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        select: {
          id: true,
          refundNumber: true,
          refundType: true,
          status: true,
          totalAmount: true,
          createdAt: true,
        },
      }),
      prisma.salesFulfillment.findMany({
        where: { companyId: cid, salesOrder: { customerId: custId } },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        select: {
          id: true,
          fulfillmentNumber: true,
          status: true,
          carrierCode: true,
          trackingNumber: true,
          createdAt: true,
        },
      }),
      prisma.couponRedemption.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { redeemedAt: 'desc' },
        take: perSourceTake,
        include: {
          coupon: { select: { code: true } },
        },
      }),
      prisma.promotionApplication.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { appliedAt: 'desc' },
        take: perSourceTake,
        include: {
          promotion: { select: { code: true, name: true } },
        },
      }),
      prisma.customerGroupHistory.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { changedAt: 'desc' },
        take: perSourceTake,
        include: {
          previousGroup: { select: { name: true } },
          newGroup: { select: { name: true } },
          changedByEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.customerCreditLimitHistory.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        include: {
          requestedByEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.customerNote.findMany({
        where: { companyId: cid, customerId: custId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        include: {
          createdByEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.customerAuditLog.findMany({
        where: { companyId: cid, customerId: custId },
        orderBy: { createdAt: 'desc' },
        take: perSourceTake,
        include: {
          actorEmployee: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);

    const events: CustomerTimelineEventDto[] = [];

    for (const o of orders) {
      events.push({
        id: `order-${o.id}`,
        category: 'ORDER',
        title: `Sales Order ${o.orderNumber}`,
        description: `Channel: ${o.salesChannel}`,
        referenceId: o.id.toString(),
        referenceNumber: o.orderNumber,
        amount: new Decimal(o.grandTotal.toString()).toFixed(2),
        status: o.status,
        actorName: o.createdByEmployee
          ? `${o.createdByEmployee.firstName} ${o.createdByEmployee.lastName}`.trim()
          : null,
        occurredAt: o.createdAt.toISOString(),
      });
    }

    for (const inv of invoices) {
      events.push({
        id: `invoice-${inv.id}`,
        category: 'INVOICE',
        title: `${inv.salesChannel} Invoice ${inv.invoiceNumber}`,
        description: `Payment status: ${inv.paymentStatus}`,
        referenceId: inv.id.toString(),
        referenceNumber: inv.invoiceNumber,
        amount: new Decimal(inv.grandTotal.toString()).toFixed(2),
        status: inv.status,
        actorName: inv.cashierEmployee
          ? `${inv.cashierEmployee.firstName} ${inv.cashierEmployee.lastName}`.trim()
          : null,
        occurredAt: inv.createdAt.toISOString(),
      });
    }

    for (const p of payments) {
      events.push({
        id: `payment-${p.id}`,
        category: 'PAYMENT',
        title: `Payment ${p.paymentNumber}`,
        description: `Method: ${p.paymentMethod}`,
        referenceId: p.id.toString(),
        referenceNumber: p.paymentNumber,
        amount: new Decimal(p.amount.toString()).toFixed(2),
        status: p.status,
        actorName: p.receivedByEmployee
          ? `${p.receivedByEmployee.firstName} ${p.receivedByEmployee.lastName}`.trim()
          : null,
        occurredAt: p.createdAt.toISOString(),
      });
    }

    for (const r of returns) {
      events.push({
        id: `return-${r.id}`,
        category: 'RETURN',
        title: `Sales Return ${r.returnNumber}`,
        description: 'Customer product return',
        referenceId: r.id.toString(),
        referenceNumber: r.returnNumber,
        amount: new Decimal(r.totalRefundAmount.toString()).toFixed(2),
        status: r.status,
        actorName: null,
        occurredAt: r.createdAt.toISOString(),
      });
    }

    for (const rf of refunds) {
      events.push({
        id: `refund-${rf.id}`,
        category: 'REFUND',
        title: `Refund ${rf.refundNumber}`,
        description: `Type: ${rf.refundType}`,
        referenceId: rf.id.toString(),
        referenceNumber: rf.refundNumber,
        amount: new Decimal(rf.totalAmount.toString()).toFixed(2),
        status: rf.status,
        actorName: null,
        occurredAt: rf.createdAt.toISOString(),
      });
    }

    for (const f of fulfillments) {
      events.push({
        id: `delivery-${f.id}`,
        category: 'DELIVERY',
        title: `Delivery ${f.fulfillmentNumber}`,
        description: f.trackingNumber
          ? `Carrier ${f.carrierCode ?? ''} · Tracking ${f.trackingNumber}`
          : 'Warehouse fulfillment dispatch',
        referenceId: f.id.toString(),
        referenceNumber: f.fulfillmentNumber,
        amount: null,
        status: f.status,
        actorName: null,
        occurredAt: f.createdAt.toISOString(),
      });
    }

    for (const cr of couponRedemptions) {
      events.push({
        id: `coupon-${cr.id}`,
        category: 'PROMOTION',
        title: `Coupon Redeemed: ${cr.coupon.code}`,
        description: 'Promotional coupon applied',
        referenceId: cr.id.toString(),
        referenceNumber: cr.coupon.code,
        amount: new Decimal(cr.discountAmount.toString()).toFixed(2),
        status: 'REDEEMED',
        actorName: null,
        occurredAt: cr.redeemedAt.toISOString(),
      });
    }

    for (const pa of promoApps) {
      events.push({
        id: `promo-${pa.id}`,
        category: 'PROMOTION',
        title: `Promotion Applied: ${pa.promotion.name}`,
        description: `Code: ${pa.promotion.code}`,
        referenceId: pa.id.toString(),
        referenceNumber: pa.promotion.code,
        amount: new Decimal(pa.discountAmount.toString()).toFixed(2),
        status: 'APPLIED',
        actorName: null,
        occurredAt: pa.appliedAt.toISOString(),
      });
    }

    for (const gh of groupHistory) {
      events.push({
        id: `group-${gh.id}`,
        category: 'GROUP',
        title: 'Customer Group Changed',
        description: `${gh.previousGroup?.name ?? 'None'} -> ${gh.newGroup?.name ?? 'None'}${gh.reason ? ` (${gh.reason})` : ''}`,
        referenceId: gh.id.toString(),
        referenceNumber: null,
        amount: null,
        status: 'UPDATED',
        actorName: gh.changedByEmployee
          ? `${gh.changedByEmployee.firstName} ${gh.changedByEmployee.lastName}`.trim()
          : null,
        occurredAt: gh.changedAt.toISOString(),
      });
    }

    for (const ch of creditHistory) {
      events.push({
        id: `credit-${ch.id}`,
        category: 'CREDIT',
        title: `Credit Limit ${ch.action}`,
        description: `${new Decimal(ch.previousLimit.toString()).toFixed(2)} -> ${new Decimal(ch.newLimit.toString()).toFixed(2)}${ch.reason ? ` (${ch.reason})` : ''}`,
        referenceId: ch.id.toString(),
        referenceNumber: null,
        amount: new Decimal(ch.newLimit.toString()).toFixed(2),
        status: ch.action,
        actorName: ch.requestedByEmployee
          ? `${ch.requestedByEmployee.firstName} ${ch.requestedByEmployee.lastName}`.trim()
          : null,
        occurredAt: ch.createdAt.toISOString(),
      });
    }

    for (const n of notes) {
      events.push({
        id: `note-${n.id}`,
        category: 'NOTE',
        title: n.title || 'Staff Note',
        description: n.content,
        referenceId: n.id.toString(),
        referenceNumber: null,
        amount: null,
        status: n.isPinned ? 'PINNED' : 'NOTE',
        actorName: `${n.createdByEmployee.firstName} ${n.createdByEmployee.lastName}`.trim(),
        occurredAt: n.createdAt.toISOString(),
      });
    }

    for (const a of auditLogs) {
      events.push({
        id: `audit-${a.id}`,
        category: 'AUDIT',
        title: `${a.entityType}: ${a.action}`,
        description: a.reason ?? `Action ${a.action} recorded`,
        referenceId: a.id.toString(),
        referenceNumber: a.entityId,
        amount: null,
        status: a.action,
        actorName: a.actorEmployee
          ? `${a.actorEmployee.firstName} ${a.actorEmployee.lastName}`.trim()
          : null,
        occurredAt: a.createdAt.toISOString(),
      });
    }

    const filtered = options?.category
      ? events.filter((e) => e.category === options.category)
      : events;

    filtered.sort(
      (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
    );

    return filtered.slice(0, limit);
  }
}

export const customerHistoryService = new CustomerHistoryService();

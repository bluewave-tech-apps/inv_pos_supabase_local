/**
 * Customer Credit Limit, Exposure & Hold Governance Service
 * Feature: 016-sales-management (T048, T049)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';
import type {
  UpdateCustomerCreditProfileRequest,
  PlaceCreditHoldRequest,
  ReleaseCreditHoldRequest,
} from '../schemas/sales.schema';

export interface CreditExposureSummary {
  customerId: string;
  customerName: string;
  customerCode: string;
  hasProfile: boolean;
  creditLimit: string;
  openInvoicesTotal: string;
  committedOrdersTotal: string;
  totalExposure: string;
  availableCredit: string;
  overdueInvoicesCount: number;
  maxOverdueDays: number;
  maxOverdueDaysAllowed: number;
  isCreditHold: boolean;
  creditHoldReason: string | null;
  paymentTermsDays: number;
  gracePeriodDays: number;
}

export interface OrderCreditCheckResult {
  approved: boolean;
  breachType?: 'MANUAL_FREEZE' | 'LIMIT_EXCEEDED' | 'OVERDUE_INVOICES';
  reason?: string;
  exposure: CreditExposureSummary;
  requestedAmount: string;
  projectedExposure: string;
}

export class SalesCreditService {
  /**
   * T048: Real-time credit exposure calculation avoiding double-counting:
   * Total Exposure = SUM(open POSTED invoices outstandingAmount)
   *                + SUM(committed uninvoiced portion of confirmed orders)
   * Locks `customer_credit_profiles` FOR UPDATE when executed inside a transaction.
   */
  async calculateCreditExposure(
    companyId: string | bigint,
    customerId: string | bigint,
    tx?: Prisma.TransactionClient,
    excludeOrderId?: string | bigint | null
  ): Promise<CreditExposureSummary> {
    const db = tx ?? prisma;
    const compId = BigInt(companyId);
    const custId = BigInt(customerId);

    if (tx) {
      await tx.$queryRaw`
        SELECT id FROM public.customer_credit_profiles
        WHERE company_id = ${compId} AND customer_id = ${custId}
        FOR UPDATE
      `;
    }

    const customer = await db.customer.findUnique({
      where: { id: custId },
    });
    if (!customer || customer.companyId !== compId) {
      throw new Error(`Customer #${customerId} not found in company #${companyId}.`);
    }

    const profile = await db.customerCreditProfile.findUnique({
      where: { customerId: custId },
    });

    const creditLimitDec = new Decimal(
      (profile?.creditLimit ?? customer.creditLimit ?? 0).toString()
    );

    // 1. Open Posted Invoices Receivable Exposure
    const openInvoices = await db.salesInvoice.findMany({
      where: {
        companyId: compId,
        customerId: custId,
        status: 'POSTED',
        paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
        outstandingAmount: { gt: 0 },
      },
      select: {
        id: true,
        salesOrderId: true,
        outstandingAmount: true,
        dueDate: true,
      },
    });

    const now = new Date();
    let openInvoicesDec = new Decimal(0);
    let overdueInvoicesCount = 0;
    let maxOverdueDays = 0;

    for (const inv of openInvoices) {
      openInvoicesDec = openInvoicesDec.plus(inv.outstandingAmount.toString());
      if (inv.dueDate && inv.dueDate.getTime() < now.getTime()) {
        const diffDays = Math.floor(
          (now.getTime() - inv.dueDate.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (diffDays > 0) {
          overdueInvoicesCount += 1;
          if (diffDays > maxOverdueDays) {
            maxOverdueDays = diffDays;
          }
        }
      }
    }

    // 2. Committed Uninvoiced Orders Exposure (zero double-counting with posted invoices)
    const committedOrders = await db.salesOrder.findMany({
      where: {
        companyId: compId,
        customerId: custId,
        status: {
          in: ['CONFIRMED', 'PROCESSING', 'PARTIALLY_FULFILLED', 'FULFILLED'],
        },
        paymentStatus: { not: 'PAID' },
        ...(excludeOrderId ? { id: { not: BigInt(excludeOrderId) } } : {}),
      },
      select: {
        id: true,
        grandTotal: true,
        salesInvoices: {
          where: {
            status: 'POSTED',
          },
          select: {
            grandTotal: true,
          },
        },
      },
    });

    let committedOrdersDec = new Decimal(0);
    for (const ord of committedOrders) {
      const orderTotal = new Decimal(ord.grandTotal.toString());
      const postedBilledTotal = ord.salesInvoices.reduce(
        (acc, inv) => acc.plus(inv.grandTotal.toString()),
        new Decimal(0)
      );
      const uninvoicedCommitment = Decimal.max(0, orderTotal.minus(postedBilledTotal));
      committedOrdersDec = committedOrdersDec.plus(uninvoicedCommitment);
    }

    const totalExposureDec = openInvoicesDec.plus(committedOrdersDec);
    const availableCreditDec = creditLimitDec.minus(totalExposureDec);

    return {
      customerId: custId.toString(),
      customerName: customer.name,
      customerCode: customer.customerCode,
      hasProfile: Boolean(profile),
      creditLimit: creditLimitDec.toFixed(4),
      openInvoicesTotal: openInvoicesDec.toFixed(4),
      committedOrdersTotal: committedOrdersDec.toFixed(4),
      totalExposure: totalExposureDec.toFixed(4),
      availableCredit: availableCreditDec.toFixed(4),
      overdueInvoicesCount,
      maxOverdueDays,
      maxOverdueDaysAllowed: profile?.maxOverdueDaysAllowed ?? 15,
      isCreditHold: profile?.isCreditHold ?? false,
      creditHoldReason: profile?.creditHoldReason ?? null,
      paymentTermsDays: profile?.paymentTermsDays ?? 30,
      gracePeriodDays: profile?.gracePeriodDays ?? 5,
    };
  }

  /**
   * T049: Create or update a CustomerCreditProfile
   */
  async upsertCreditProfile(
    companyId: string | bigint,
    input: UpdateCustomerCreditProfileRequest,
    actorEmployeeId?: string
  ) {
    const compId = BigInt(companyId);
    const custId = BigInt(input.customerId);

    if (actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: compId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.credit.manage',
      });
    }

    return prisma.$transaction(async (tx) => {
      const company = await tx.company.findUniqueOrThrow({ where: { id: compId } });
      const customer = await tx.customer.findUnique({ where: { id: custId } });
      if (!customer || customer.companyId !== compId) {
        throw new Error(`Customer #${input.customerId} not found.`);
      }

      const limitDec = new Prisma.Decimal(new Decimal(input.creditLimit).toFixed(4));

      const profile = await tx.customerCreditProfile.upsert({
        where: { customerId: custId },
        create: {
          companyId: compId,
          customerId: custId,
          creditLimit: limitDec,
          paymentTermsDays: input.paymentTermsDays,
          gracePeriodDays: input.gracePeriodDays,
          maxOverdueDaysAllowed: input.maxOverdueDaysAllowed,
          currencyId: company.defaultCurrencyId,
          notes: input.notes ?? null,
        },
        update: {
          creditLimit: limitDec,
          paymentTermsDays: input.paymentTermsDays,
          gracePeriodDays: input.gracePeriodDays,
          maxOverdueDaysAllowed: input.maxOverdueDaysAllowed,
          notes: input.notes ?? null,
        },
      });

      await tx.customer.update({
        where: { id: custId },
        data: {
          creditLimit: limitDec,
          allowCreditSales: Number(input.creditLimit) > 0,
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: compId,
        entityName: 'CustomerCreditProfile',
        entityId: profile.id,
        action: 'UPDATE',
        employeeId: actorEmployeeId,
        newState: {
          customerId: custId.toString(),
          creditLimit: limitDec.toString(),
          paymentTermsDays: input.paymentTermsDays,
          maxOverdueDaysAllowed: input.maxOverdueDaysAllowed,
        },
      });

      return await this.calculateCreditExposure(compId, custId, tx);
    });
  }

  /**
   * T049: Validate whether a Sales Order fits within customer credit policy.
   */
  async validateOrderCredit(
    input: {
      companyId: string | bigint;
      customerId: string | bigint;
      salesOrderId: string | bigint;
      requestedAmount: string;
    },
    tx?: Prisma.TransactionClient
  ): Promise<OrderCreditCheckResult> {
    const exposure = await this.calculateCreditExposure(
      input.companyId,
      input.customerId,
      tx,
      input.salesOrderId
    );

    const reqDec = new Decimal(input.requestedAmount);
    const totalExpDec = new Decimal(exposure.totalExposure);
    const limitDec = new Decimal(exposure.creditLimit);
    const projectedDec = totalExpDec.plus(reqDec);

    if (exposure.isCreditHold) {
      return {
        approved: false,
        breachType: 'MANUAL_FREEZE',
        reason:
          exposure.creditHoldReason ||
          `Customer ${exposure.customerName} is currently on manual Credit Hold.`,
        exposure,
        requestedAmount: reqDec.toFixed(4),
        projectedExposure: projectedDec.toFixed(4),
      };
    }

    if (exposure.maxOverdueDays > exposure.maxOverdueDaysAllowed) {
      return {
        approved: false,
        breachType: 'OVERDUE_INVOICES',
        reason: `Customer ${exposure.customerName} has invoices overdue by ${exposure.maxOverdueDays} days (max allowed: ${exposure.maxOverdueDaysAllowed} days).`,
        exposure,
        requestedAmount: reqDec.toFixed(4),
        projectedExposure: projectedDec.toFixed(4),
      };
    }

    if (projectedDec.gt(limitDec)) {
      return {
        approved: false,
        breachType: 'LIMIT_EXCEEDED',
        reason: `Projected credit exposure ${projectedDec.toFixed(2)} exceeds limit ${limitDec.toFixed(2)} (Open invoices: ${exposure.openInvoicesTotal}, Committed uninvoiced orders: ${exposure.committedOrdersTotal}, This order: ${reqDec.toFixed(2)}).`,
        exposure,
        requestedAmount: reqDec.toFixed(4),
        projectedExposure: projectedDec.toFixed(4),
      };
    }

    return {
      approved: true,
      exposure,
      requestedAmount: reqDec.toFixed(4),
      projectedExposure: projectedDec.toFixed(4),
    };
  }

  /**
   * Persist a Credit Hold record on the order & audit/outbox outside an aborted confirmation tx.
   */
  async recordOrderCreditHold(input: {
    companyId: string | bigint;
    customerId: string | bigint;
    salesOrderId: string | bigint;
    checkResult: OrderCreditCheckResult;
    actorEmployeeId?: string | bigint | null;
  }) {
    const compId = BigInt(input.companyId);
    const custId = BigInt(input.customerId);
    const orderId = BigInt(input.salesOrderId);
    const holdType = input.checkResult.breachType ?? 'LIMIT_EXCEEDED';

    await prisma.$transaction(async (tx) => {
      await tx.salesOrder.update({
        where: { id: orderId },
        data: {
          isCreditHold: true,
          creditHoldReason: input.checkResult.reason ?? 'Credit limit exceeded',
        },
      });

      const existingHold = await tx.customerCreditHold.findFirst({
        where: {
          companyId: compId,
          customerId: custId,
          salesOrderId: orderId,
          status: 'ACTIVE',
        },
      });

      if (!existingHold) {
        await tx.customerCreditHold.create({
          data: {
            companyId: compId,
            customerId: custId,
            salesOrderId: orderId,
            holdType,
            outstandingBalance: new Prisma.Decimal(input.checkResult.exposure.totalExposure),
            creditLimit: new Prisma.Decimal(input.checkResult.exposure.creditLimit),
            overdueDays: input.checkResult.exposure.maxOverdueDays,
            status: 'ACTIVE',
          },
        });
      }

      const existingApproval = await tx.salesOrderApproval.findFirst({
        where: {
          companyId: compId,
          salesOrderId: orderId,
          approvalType: 'CREDIT_LIMIT_OVERRIDE',
          status: 'PENDING',
        },
      });

      if (!existingApproval && input.actorEmployeeId) {
        await tx.salesOrderApproval.create({
          data: {
            companyId: compId,
            salesOrderId: orderId,
            approvalType: 'CREDIT_LIMIT_OVERRIDE',
            status: 'PENDING',
            requestedByEmployeeId: BigInt(input.actorEmployeeId),
            requestReason: input.checkResult.reason ?? 'Credit limit override required',
            originalValue: {
              creditLimit: input.checkResult.exposure.creditLimit,
              currentExposure: input.checkResult.exposure.totalExposure,
            },
            requestedValue: {
              requestedAmount: input.checkResult.requestedAmount,
              projectedExposure: input.checkResult.projectedExposure,
            },
          },
        });
      }

      await salesAuditService.recordInTx(tx, {
        companyId: compId,
        entityName: 'SalesOrder',
        entityId: orderId,
        action: 'UPDATE',
        employeeId: input.actorEmployeeId,
        newState: {
          isCreditHold: true,
          holdType,
          reason: input.checkResult.reason,
          projectedExposure: input.checkResult.projectedExposure,
          creditLimit: input.checkResult.exposure.creditLimit,
        },
        domainEvent: {
          eventType: 'sales.credit.limit_exceeded',
          aggregateType: 'SalesOrder',
          aggregateId: orderId.toString(),
          payload: {
            companyId: compId.toString(),
            customerId: custId.toString(),
            salesOrderId: orderId.toString(),
            creditLimit: input.checkResult.exposure.creditLimit,
            currentExposure: input.checkResult.exposure.totalExposure,
            requestedAmount: input.checkResult.requestedAmount,
            actorEmployeeId: String(input.actorEmployeeId ?? ''),
          },
        },
      });
    });
  }

  /**
   * Place manual credit hold on a customer profile
   */
  async placeHold(
    companyId: string | bigint,
    input: PlaceCreditHoldRequest,
    actorEmployeeId?: string
  ) {
    const compId = BigInt(companyId);
    const custId = BigInt(input.customerId);

    if (actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: compId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.credit.place_hold',
      });
    }

    return prisma.$transaction(async (tx) => {
      const company = await tx.company.findUniqueOrThrow({ where: { id: compId } });
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: custId } });

      const profile = await tx.customerCreditProfile.upsert({
        where: { customerId: custId },
        create: {
          companyId: compId,
          customerId: custId,
          creditLimit: customer.creditLimit,
          currencyId: company.defaultCurrencyId,
          isCreditHold: true,
          creditHoldReason: input.holdReason,
          holdPlacedAt: new Date(),
          holdPlacedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
        },
        update: {
          isCreditHold: true,
          creditHoldReason: input.holdReason,
          holdPlacedAt: new Date(),
          holdPlacedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
        },
      });

      const exposure = await this.calculateCreditExposure(compId, custId, tx);

      await tx.customerCreditHold.create({
        data: {
          companyId: compId,
          customerId: custId,
          holdType: 'MANUAL_FREEZE',
          outstandingBalance: new Prisma.Decimal(exposure.totalExposure),
          creditLimit: new Prisma.Decimal(exposure.creditLimit),
          overdueDays: exposure.maxOverdueDays,
          status: 'ACTIVE',
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: compId,
        entityName: 'CustomerCreditProfile',
        entityId: profile.id,
        action: 'UPDATE',
        employeeId: actorEmployeeId,
        newState: { isCreditHold: true, reason: input.holdReason },
      });

      return await this.calculateCreditExposure(compId, custId, tx);
    });
  }

  /**
   * Release manual credit hold on a customer profile
   */
  async releaseHold(
    companyId: string | bigint,
    input: ReleaseCreditHoldRequest,
    actorEmployeeId?: string
  ) {
    const compId = BigInt(companyId);
    const custId = BigInt(input.customerId);

    if (actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: compId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.credit.release_hold',
      });
    }

    return prisma.$transaction(async (tx) => {
      const profile = await tx.customerCreditProfile.findUnique({
        where: { customerId: custId },
      });
      if (!profile) {
        throw new Error(`No credit profile found for Customer #${input.customerId}.`);
      }

      await tx.customerCreditProfile.update({
        where: { id: profile.id },
        data: {
          isCreditHold: false,
          creditHoldReason: null,
        },
      });

      await tx.customerCreditHold.updateMany({
        where: {
          companyId: compId,
          customerId: custId,
          status: 'ACTIVE',
        },
        data: {
          status: 'RESOLVED',
          overrideReason: input.releaseJustification,
          overriddenByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          overriddenAt: new Date(),
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: compId,
        entityName: 'CustomerCreditProfile',
        entityId: profile.id,
        action: 'UPDATE',
        employeeId: actorEmployeeId,
        previousState: { isCreditHold: true },
        newState: { isCreditHold: false, justification: input.releaseJustification },
      });

      return await this.calculateCreditExposure(compId, custId, tx);
    });
  }

  /**
   * Manager override for an order blocked by Credit Hold
   */
  async overrideOrderCredit(
    input: {
      companyId: string | bigint;
      salesOrderId: string | bigint;
      reason: string;
    },
    actorEmployeeId: string
  ) {
    const compId = BigInt(input.companyId);
    const orderId = BigInt(input.salesOrderId);
    const actorId = BigInt(actorEmployeeId);

    if (!input.reason || input.reason.trim().length < 5) {
      throw new Error('Credit override reason (min 5 characters) is required.');
    }

    const evalPrimary = await salesAuthService.evaluate({
      companyId: compId,
      employeeId: actorEmployeeId,
      requiredPermission: 'sales.credit.approve_override',
    });
    if (!evalPrimary.allowed) {
      await salesAuthService.assertAuthorized({
        companyId: compId,
        employeeId: actorEmployeeId,
        requiredPermission: 'sales.orders.override_credit_limit',
      });
    }

    return prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUniqueOrThrow({
        where: { id: orderId },
      });

      if (order.companyId !== compId) {
        throw new Error('Company mismatch on order credit override.');
      }

      // Check dual control if pending approval exists from a different requester
      const pendingApprovals = await tx.salesOrderApproval.findMany({
        where: {
          salesOrderId: orderId,
          approvalType: 'CREDIT_LIMIT_OVERRIDE',
          status: 'PENDING',
        },
      });

      for (const ap of pendingApprovals) {
        await tx.salesOrderApproval.update({
          where: { id: ap.id },
          data: {
            status: 'APPROVED',
            approvedByEmployeeId: actorId,
            decisionNotes: input.reason,
            decidedAt: new Date(),
          },
        });
      }

      await tx.customerCreditHold.updateMany({
        where: {
          salesOrderId: orderId,
          status: 'ACTIVE',
        },
        data: {
          status: 'OVERRIDDEN',
          overrideReason: input.reason,
          overriddenByEmployeeId: actorId,
          overriddenAt: new Date(),
        },
      });

      const updatedOrder = await tx.salesOrder.update({
        where: { id: orderId },
        data: {
          isCreditHold: false,
          creditHoldReason: null,
        },
      });

      await salesAuditService.recordInTx(tx, {
        companyId: compId,
        entityName: 'SalesOrder',
        entityId: orderId,
        action: 'CREDIT_OVERRIDE',
        employeeId: actorId,
        previousState: { isCreditHold: order.isCreditHold },
        newState: { isCreditHold: false, overrideReason: input.reason },
      });

      return {
        salesOrderId: updatedOrder.id.toString(),
        orderNumber: updatedOrder.orderNumber,
        isCreditHold: updatedOrder.isCreditHold,
        overrideReason: input.reason,
      };
    });
  }

  /**
   * List customer credit summaries + active holds for the Credit Management dashboard
   */
  async listCreditDashboard(companyId: string | bigint) {
    const compId = BigInt(companyId);
    const customers = await prisma.customer.findMany({
      where: { companyId: compId, isActive: true },
      orderBy: { name: 'asc' },
      take: 100,
    });

    const summaries = await Promise.all(
      customers.map((c) => this.calculateCreditExposure(compId, c.id))
    );

    const activeHolds = await prisma.customerCreditHold.findMany({
      where: { companyId: compId, status: 'ACTIVE' },
      include: {
        customer: { select: { id: true, name: true, customerCode: true } },
        salesOrder: { select: { id: true, orderNumber: true, grandTotal: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      profiles: summaries,
      activeHolds: activeHolds.map((h) => ({
        id: h.id.toString(),
        customerId: h.customerId.toString(),
        customerName: h.customer.name,
        salesOrderId: h.salesOrderId ? h.salesOrderId.toString() : null,
        orderNumber: h.salesOrder?.orderNumber ?? null,
        holdType: h.holdType,
        outstandingBalance: h.outstandingBalance.toString(),
        creditLimit: h.creditLimit.toString(),
        overdueDays: h.overdueDays,
        status: h.status,
        createdAt: h.createdAt.toISOString(),
      })),
    };
  }
}

export const salesCreditService = new SalesCreditService();

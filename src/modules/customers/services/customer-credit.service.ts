/**
 * Customer Credit Profile, Maker-Checker Approval & Finance Exposure Service
 * Feature: 018-customer-management (T052)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { salesCreditService } from '@/modules/sales/services/sales-credit.service';
import {
  ApproveCreditLimitSchema,
  CreditHoldInputSchema,
  CreditReleaseInputSchema,
  UpdateCreditProfileInputSchema,
  type CreditHoldInput,
  type CreditReleaseInput,
  type UpdateCreditProfileInput,
} from '../schemas/customer.schema';
import type {
  CustomerCreditExposureDto,
  CustomerCreditLimitHistoryDto,
} from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { customerAuthService } from './customer-auth.service';
import { customerSettingsService } from './customer-settings.service';
import { CustomerDomainError } from './customer.service';

export class CustomerCreditService {
  /**
   * Authoritative Finance-sourced credit exposure + profile view.
   */
  async getCreditExposure(
    companyId: string | bigint,
    customerId: string | bigint
  ): Promise<CustomerCreditExposureDto> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const exposure = await salesCreditService.calculateCreditExposure(cid, custId);

    const [customer, profile, company, overdueInvoices] = await Promise.all([
      prisma.customer.findUniqueOrThrow({
        where: { id: custId },
        select: {
          allowCreditSales: true,
          paymentTerms: true,
          creditLimit: true,
        },
      }),
      prisma.customerCreditProfile.findUnique({
        where: { customerId: custId },
        include: { currency: { select: { id: true, code: true } } },
      }),
      prisma.company.findUniqueOrThrow({
        where: { id: cid },
        include: { defaultCurrency: { select: { id: true, code: true } } },
      }),
      prisma.salesInvoice.findMany({
        where: {
          companyId: cid,
          customerId: custId,
          status: 'POSTED',
          paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
          outstandingAmount: { gt: 0 },
          dueDate: { lt: new Date() },
        },
        select: { outstandingAmount: true },
      }),
    ]);

    const overdueBalanceDec = overdueInvoices.reduce(
      (acc, inv) => acc.plus(inv.outstandingAmount.toString()),
      new Decimal(0)
    );

    return {
      customerId: custId.toString(),
      allowCreditSales: Boolean(profile?.allowCreditSales ?? customer.allowCreditSales),
      creditLimit: exposure.creditLimit,
      currencyId: profile?.currencyId ?? company.defaultCurrencyId,
      currencyCode: profile?.currency?.code ?? company.defaultCurrency.code,
      paymentTerms: profile?.paymentTerms ?? customer.paymentTerms ?? null,
      paymentTermsDays: exposure.paymentTermsDays,
      gracePeriodDays: exposure.gracePeriodDays,
      maxOverdueDaysAllowed: exposure.maxOverdueDaysAllowed,
      outstandingBalance: exposure.openInvoicesTotal,
      committedOrdersTotal: exposure.committedOrdersTotal,
      totalExposure: exposure.totalExposure,
      availableCredit: exposure.availableCredit,
      overdueBalance: overdueBalanceDec.toFixed(4),
      overdueInvoicesCount: exposure.overdueInvoicesCount,
      maxOverdueDays: exposure.maxOverdueDays,
      isCreditHold: exposure.isCreditHold,
      creditHoldReason: exposure.creditHoldReason,
      holdPlacedAt: profile?.holdPlacedAt ? profile.holdPlacedAt.toISOString() : null,
      approvalStatus: profile?.approvalStatus ?? 'NOT_REQUIRED',
      pendingCreditLimit: profile?.pendingCreditLimit
        ? new Decimal(profile.pendingCreditLimit.toString()).toFixed(4)
        : null,
      effectiveFrom: profile?.effectiveFrom ? profile.effectiveFrom.toISOString() : null,
      effectiveTo: profile?.effectiveTo ? profile.effectiveTo.toISOString() : null,
      notes: profile?.notes ?? null,
    };
  }

  /**
   * Updates credit profile; queues credit limit changes for Maker-Checker approval
   * when `credit_approval_required = true` and the limit changed.
   */
  async updateCreditProfile(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: UpdateCreditProfileInput,
    actorEmployeeId: string | bigint
  ): Promise<CustomerCreditExposureDto> {
    const input = UpdateCreditProfileInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    await prisma.$transaction(async (tx) => {
      const settings = await customerSettingsService.getSettings(cid, tx);
      if (!settings.creditEnabled && input.allowCreditSales) {
        throw new CustomerDomainError('Customer credit is disabled in module settings.');
      }

      const customer = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
      });
      if (!customer) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }
      if (customer.isWalkin && (input.allowCreditSales || Number(input.creditLimit) > 0)) {
        throw new CustomerDomainError(
          'Walk-in Customer cannot be granted credit limits or credit sales.',
          'WALKIN_PROTECTED',
          400
        );
      }

      if (input.effectiveFrom && input.effectiveTo) {
        if (new Date(input.effectiveTo) < new Date(input.effectiveFrom)) {
          throw new CustomerDomainError('Effective To date cannot precede Effective From date.');
        }
      }

      const existing = await tx.customerCreditProfile.findUnique({
        where: { customerId: custId },
      });

      const previousLimitDec = new Decimal(
        (existing?.creditLimit ?? customer.creditLimit ?? 0).toString()
      );
      const requestedLimitDec = new Decimal(input.creditLimit);
      const limitChanged = !previousLimitDec.equals(requestedLimitDec);
      const requiresApproval = Boolean(settings.creditApprovalRequired && limitChanged);

      const profile = existing
        ? await tx.customerCreditProfile.update({
            where: { id: existing.id },
            data: {
              allowCreditSales: input.allowCreditSales,
              creditLimit: requiresApproval
                ? previousLimitDec.toFixed(4)
                : requestedLimitDec.toFixed(4),
              pendingCreditLimit: requiresApproval ? requestedLimitDec.toFixed(4) : null,
              approvalStatus: requiresApproval ? 'PENDING' : 'NOT_REQUIRED',
              currencyId: input.currencyId,
              paymentTerms: input.paymentTerms ?? null,
              paymentTermsDays: input.paymentTermsDays,
              gracePeriodDays: input.gracePeriodDays,
              maxOverdueDaysAllowed: input.maxOverdueDaysAllowed,
              effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
              effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
              notes: input.reason ?? existing.notes,
              updatedByEmployeeId: empId,
            },
          })
        : await tx.customerCreditProfile.create({
            data: {
              companyId: cid,
              customerId: custId,
              allowCreditSales: input.allowCreditSales,
              creditLimit: requiresApproval ? '0.0000' : requestedLimitDec.toFixed(4),
              pendingCreditLimit: requiresApproval ? requestedLimitDec.toFixed(4) : null,
              approvalStatus: requiresApproval ? 'PENDING' : 'NOT_REQUIRED',
              currencyId: input.currencyId,
              paymentTerms: input.paymentTerms ?? null,
              paymentTermsDays: input.paymentTermsDays,
              gracePeriodDays: input.gracePeriodDays,
              maxOverdueDaysAllowed: input.maxOverdueDaysAllowed,
              effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
              effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
              notes: input.reason ?? null,
              updatedByEmployeeId: empId,
            },
          });

      await tx.customer.update({
        where: { id: custId },
        data: {
          allowCreditSales: input.allowCreditSales,
          paymentTerms: input.paymentTerms ?? `NET_${input.paymentTermsDays}`,
          ...(requiresApproval ? {} : { creditLimit: requestedLimitDec.toFixed(4) }),
          updatedByEmployeeId: empId,
        },
      });

      if (limitChanged) {
        await tx.customerCreditLimitHistory.create({
          data: {
            companyId: cid,
            customerId: custId,
            creditProfileId: profile.id,
            action: requiresApproval ? 'REQUESTED' : 'UPDATED',
            previousLimit: previousLimitDec.toFixed(4),
            newLimit: requestedLimitDec.toFixed(4),
            requestedByEmployeeId: empId,
            approvedByEmployeeId: requiresApproval ? null : empId,
            reason: input.reason ?? null,
          },
        });
      }

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerCreditProfile',
        entityId: profile.id,
        action: requiresApproval ? 'CREDIT_LIMIT_REQUESTED' : 'CREDIT_PROFILE_UPDATED',
        actorEmployeeId: empId,
        oldValues: {
          creditLimit: previousLimitDec.toFixed(4),
          allowCreditSales: existing?.allowCreditSales ?? customer.allowCreditSales,
        },
        newValues: {
          creditLimit: requiresApproval
            ? previousLimitDec.toFixed(4)
            : requestedLimitDec.toFixed(4),
          pendingCreditLimit: requiresApproval ? requestedLimitDec.toFixed(4) : null,
          allowCreditSales: input.allowCreditSales,
        },
        reason: input.reason ?? null,
        recordSecurityAudit: true,
        ...(!requiresApproval && limitChanged
          ? {
              domainEvent: {
                eventType: 'customer.credit_limit_changed' as const,
                aggregateType: 'Customer',
                aggregateId: custId.toString(),
                payload: {
                  companyId: cid.toString(),
                  customerId: custId.toString(),
                  customerCode: customer.customerCode,
                  previousLimit: previousLimitDec.toFixed(4),
                  newLimit: requestedLimitDec.toFixed(4),
                  actorEmployeeId: empId.toString(),
                  reason: input.reason ?? null,
                },
              },
            }
          : {}),
      });
    });

    return this.getCreditExposure(cid, custId);
  }

  /**
   * Approves or rejects a pending credit limit request with strict Maker-Checker enforcement.
   */
  async decideCreditLimitApproval(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: { decision: 'APPROVE' | 'REJECT'; reason?: string | null },
    actorEmployeeId: string | bigint
  ): Promise<CustomerCreditExposureDto> {
    const input = ApproveCreditLimitSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    await prisma.$transaction(async (tx) => {
      const profile = await tx.customerCreditProfile.findUnique({
        where: { customerId: custId },
        include: { customer: { select: { companyId: true, customerCode: true } } },
      });
      if (!profile || profile.customer.companyId !== cid) {
        throw new CustomerDomainError('Credit profile not found.', 'NOT_FOUND', 404);
      }
      if (profile.approvalStatus !== 'PENDING' || profile.pendingCreditLimit === null) {
        throw new CustomerDomainError(
          'No pending credit limit approval found for this customer.',
          'INVALID_STATE',
          400
        );
      }

      const lastRequest = await tx.customerCreditLimitHistory.findFirst({
        where: {
          companyId: cid,
          customerId: custId,
          action: 'REQUESTED',
        },
        orderBy: { id: 'desc' },
      });

      const requesterId = lastRequest?.requestedByEmployeeId ?? profile.updatedByEmployeeId;
      customerAuthService.assertNotSelfApproval(requesterId, empId, 'credit limit change');

      const prevLimitDec = new Decimal(profile.creditLimit.toString());
      const targetLimitDec = new Decimal(profile.pendingCreditLimit.toString());

      if (input.decision === 'APPROVE') {
        await tx.customerCreditProfile.update({
          where: { id: profile.id },
          data: {
            creditLimit: targetLimitDec.toFixed(4),
            pendingCreditLimit: null,
            approvalStatus: 'APPROVED',
            approvedByEmployeeId: empId,
            approvedAt: new Date(),
            updatedByEmployeeId: empId,
          },
        });

        await tx.customer.update({
          where: { id: custId },
          data: {
            creditLimit: targetLimitDec.toFixed(4),
            updatedByEmployeeId: empId,
          },
        });

        await tx.customerCreditLimitHistory.create({
          data: {
            companyId: cid,
            customerId: custId,
            creditProfileId: profile.id,
            action: 'APPROVED',
            previousLimit: prevLimitDec.toFixed(4),
            newLimit: targetLimitDec.toFixed(4),
            requestedByEmployeeId: requesterId ?? null,
            approvedByEmployeeId: empId,
            reason: input.reason ?? 'Approved by credit authority',
          },
        });

        await customerAuditService.recordInTx(tx, {
          companyId: cid,
          customerId: custId,
          entityType: 'CustomerCreditProfile',
          entityId: profile.id,
          action: 'CREDIT_LIMIT_APPROVED',
          actorEmployeeId: empId,
          oldValues: { creditLimit: prevLimitDec.toFixed(4) },
          newValues: { creditLimit: targetLimitDec.toFixed(4) },
          reason: input.reason ?? null,
          recordSecurityAudit: true,
          domainEvent: {
            eventType: 'customer.credit_limit_changed',
            aggregateType: 'Customer',
            aggregateId: custId.toString(),
            payload: {
              companyId: cid.toString(),
              customerId: custId.toString(),
              customerCode: profile.customer.customerCode,
              previousLimit: prevLimitDec.toFixed(4),
              newLimit: targetLimitDec.toFixed(4),
              actorEmployeeId: empId.toString(),
              reason: input.reason ?? null,
            },
          },
        });
      } else {
        await tx.customerCreditProfile.update({
          where: { id: profile.id },
          data: {
            pendingCreditLimit: null,
            approvalStatus: 'REJECTED',
            approvedByEmployeeId: empId,
            approvedAt: new Date(),
            updatedByEmployeeId: empId,
          },
        });

        await tx.customerCreditLimitHistory.create({
          data: {
            companyId: cid,
            customerId: custId,
            creditProfileId: profile.id,
            action: 'REJECTED',
            previousLimit: prevLimitDec.toFixed(4),
            newLimit: targetLimitDec.toFixed(4),
            requestedByEmployeeId: requesterId ?? null,
            approvedByEmployeeId: empId,
            reason: input.reason ?? 'Rejected by credit authority',
          },
        });

        await customerAuditService.recordInTx(tx, {
          companyId: cid,
          customerId: custId,
          entityType: 'CustomerCreditProfile',
          entityId: profile.id,
          action: 'CREDIT_LIMIT_REJECTED',
          actorEmployeeId: empId,
          reason: input.reason ?? null,
          recordSecurityAudit: true,
        });
      }
    });

    return this.getCreditExposure(cid, custId);
  }

  async placeCreditHold(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: CreditHoldInput,
    actorEmployeeId: string | bigint
  ): Promise<CustomerCreditExposureDto> {
    const input = CreditHoldInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    const exposure = await this.getCreditExposure(cid, custId);

    await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirstOrThrow({
        where: { id: custId, companyId: cid },
      });

      const company = await tx.company.findUniqueOrThrow({
        where: { id: cid },
        select: { defaultCurrencyId: true },
      });

      const profile = await tx.customerCreditProfile.upsert({
        where: { customerId: custId },
        update: {
          isCreditHold: true,
          creditHoldReason: input.reason,
          holdPlacedAt: new Date(),
          holdPlacedByEmployeeId: empId,
          updatedByEmployeeId: empId,
        },
        create: {
          companyId: cid,
          customerId: custId,
          allowCreditSales: cust.allowCreditSales,
          creditLimit: cust.creditLimit,
          currencyId: company.defaultCurrencyId,
          isCreditHold: true,
          creditHoldReason: input.reason,
          holdPlacedAt: new Date(),
          holdPlacedByEmployeeId: empId,
          updatedByEmployeeId: empId,
        },
      });

      await tx.customerCreditHold.create({
        data: {
          companyId: cid,
          customerId: custId,
          holdType: 'MANUAL_FREEZE',
          outstandingBalance: exposure.totalExposure,
          creditLimit: exposure.creditLimit,
          overdueDays: exposure.maxOverdueDays,
          status: 'ACTIVE',
          overrideReason: input.reason,
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerCreditProfile',
        entityId: profile.id,
        action: 'CREDIT_HOLD_PLACED',
        actorEmployeeId: empId,
        newValues: { isCreditHold: true },
        reason: input.reason,
        recordSecurityAudit: true,
        domainEvent: {
          eventType: 'customer.credit_hold',
          aggregateType: 'Customer',
          aggregateId: custId.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: custId.toString(),
            customerCode: cust.customerCode,
            isCreditHold: true,
            actorEmployeeId: empId.toString(),
            reason: input.reason,
          },
        },
      });
    });

    return this.getCreditExposure(cid, custId);
  }

  async releaseCreditHold(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: CreditReleaseInput,
    actorEmployeeId: string | bigint
  ): Promise<CustomerCreditExposureDto> {
    const input = CreditReleaseInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId = BigInt(String(actorEmployeeId));

    await prisma.$transaction(async (tx) => {
      const profile = await tx.customerCreditProfile.findUnique({
        where: { customerId: custId },
        include: { customer: { select: { companyId: true, customerCode: true } } },
      });
      if (!profile || profile.customer.companyId !== cid) {
        throw new CustomerDomainError('Credit profile not found.', 'NOT_FOUND', 404);
      }

      await tx.customerCreditProfile.update({
        where: { id: profile.id },
        data: {
          isCreditHold: false,
          creditHoldReason: null,
          updatedByEmployeeId: empId,
        },
      });

      await tx.customerCreditHold.updateMany({
        where: { companyId: cid, customerId: custId, status: 'ACTIVE' },
        data: {
          status: 'RESOLVED',
          overrideReason: input.reason,
          overriddenByEmployeeId: empId,
          overriddenAt: new Date(),
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerCreditProfile',
        entityId: profile.id,
        action: 'CREDIT_HOLD_RELEASED',
        actorEmployeeId: empId,
        newValues: { isCreditHold: false },
        reason: input.reason,
        recordSecurityAudit: true,
        domainEvent: {
          eventType: 'customer.credit_released',
          aggregateType: 'Customer',
          aggregateId: custId.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: custId.toString(),
            customerCode: profile.customer.customerCode,
            isCreditHold: false,
            actorEmployeeId: empId.toString(),
            reason: input.reason,
          },
        },
      });
    });

    return this.getCreditExposure(cid, custId);
  }

  async listCreditLimitHistory(
    companyId: string | bigint,
    customerId: string | bigint
  ): Promise<CustomerCreditLimitHistoryDto[]> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const rows = await prisma.customerCreditLimitHistory.findMany({
      where: { companyId: cid, customerId: custId },
      include: {
        requestedByEmployee: { select: { firstName: true, lastName: true } },
        approvedByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return rows.map((r) => ({
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      customerId: r.customerId.toString(),
      creditProfileId: r.creditProfileId.toString(),
      action: r.action,
      previousLimit: new Decimal(r.previousLimit.toString()).toFixed(4),
      newLimit: new Decimal(r.newLimit.toString()).toFixed(4),
      requestedByEmployeeId: r.requestedByEmployeeId
        ? r.requestedByEmployeeId.toString()
        : null,
      requestedByEmployeeName: r.requestedByEmployee
        ? `${r.requestedByEmployee.firstName} ${r.requestedByEmployee.lastName}`.trim()
        : null,
      approvedByEmployeeId: r.approvedByEmployeeId
        ? r.approvedByEmployeeId.toString()
        : null,
      approvedByEmployeeName: r.approvedByEmployee
        ? `${r.approvedByEmployee.firstName} ${r.approvedByEmployee.lastName}`.trim()
        : null,
      reason: r.reason ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async listPendingCreditApprovals(companyId: string | bigint) {
    const cid = BigInt(String(companyId));
    const rows = await prisma.customerCreditProfile.findMany({
      where: { companyId: cid, approvalStatus: 'PENDING' },
      include: {
        customer: { select: { id: true, customerCode: true, name: true } },
        currency: { select: { code: true } },
        updatedByEmployee: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.map((r) => ({
      profileId: r.id.toString(),
      customerId: r.customer.id.toString(),
      customerCode: r.customer.customerCode,
      customerName: r.customer.name,
      currentLimit: new Decimal(r.creditLimit.toString()).toFixed(4),
      pendingCreditLimit: r.pendingCreditLimit
        ? new Decimal(r.pendingCreditLimit.toString()).toFixed(4)
        : null,
      currencyCode: r.currency.code,
      requestedByName: r.updatedByEmployee
        ? `${r.updatedByEmployee.firstName} ${r.updatedByEmployee.lastName}`.trim()
        : null,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async listCreditHolds(companyId: string | bigint) {
    const cid = BigInt(String(companyId));
    const rows = await prisma.customerCreditProfile.findMany({
      where: { companyId: cid, isCreditHold: true },
      include: {
        customer: { select: { id: true, customerCode: true, name: true, status: true } },
        currency: { select: { code: true } },
        holdPlacedByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { holdPlacedAt: 'desc' },
    });

    return rows.map((r) => ({
      profileId: r.id.toString(),
      customerId: r.customer.id.toString(),
      customerCode: r.customer.customerCode,
      customerName: r.customer.name,
      customerStatus: r.customer.status,
      creditLimit: new Decimal(r.creditLimit.toString()).toFixed(4),
      currencyCode: r.currency.code,
      creditHoldReason: r.creditHoldReason,
      holdPlacedAt: r.holdPlacedAt ? r.holdPlacedAt.toISOString() : null,
      holdPlacedByName: r.holdPlacedByEmployee
        ? `${r.holdPlacedByEmployee.firstName} ${r.holdPlacedByEmployee.lastName}`.trim()
        : null,
    }));
  }
}

export const customerCreditService = new CustomerCreditService();

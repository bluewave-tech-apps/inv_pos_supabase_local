/**
 * Supplier Credit Management & Financial Exposure Service
 * Feature: 009-supplier-management (US3: T033)
 * @module modules/suppliers/services/supplier-credit.service
 */

import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import {
  UpdateSupplierFinancialsSchema,
  type UpdateSupplierFinancialsInput,
} from '../schemas/supplier-financials.schema';
import { SupplierAuditService } from './supplier-audit.service';
import type { SupplierFinancialExposureDTO, SupplierDetailDTO } from '../types/supplier.types';

export class SupplierCreditService {
  private auditService: SupplierAuditService;

  constructor() {
    this.auditService = new SupplierAuditService();
  }

  /**
   * Update supplier financial terms, payment mode, and credit limits
   */
  async updateFinancialTerms(
    input: UpdateSupplierFinancialsInput,
    context: { companyId: bigint; employeeId: bigint }
  ) {
    const validated = UpdateSupplierFinancialsSchema.parse(input);
    const supplierId = BigInt(validated.supplierId);

    const existing = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    });

    const updated = await prisma.supplier.update({
      where: { id: supplierId },
      data: {
        paymentMode: validated.paymentMode,
        creditLimit: new Decimal(validated.creditLimit),
        creditPeriodDays: validated.creditPeriodDays,
        creditRating: validated.creditRating || null,
        paymentTerms: validated.paymentTerms || null,
      },
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'FINANCIAL_TERMS_UPDATED',
      actorEmployeeId: context.employeeId,
      details: `Updated financial terms: mode=${validated.paymentMode}, limit=${validated.creditLimit}, period=${validated.creditPeriodDays}d`,
    });

    return updated;
  }

  /**
   * Calculate real-time financial exposure and credit limit utilization
   */
  async getCreditExposure(
    supplierId: bigint,
    companyId: bigint
  ): Promise<SupplierFinancialExposureDTO> {
    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId },
      select: {
        id: true,
        creditLimit: true,
        creditPeriodDays: true,
        paymentMode: true,
      },
    });

    // Aggregate open commitments from Purchase Orders in active lifecycle
    const openOrders = await prisma.purchaseOrder.findMany({
      where: {
        supplierId,
        companyId,
        status: { in: ['PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED'] },
      },
      select: {
        grandTotal: true,
      },
    });

    const creditLimit = new Decimal(supplier.creditLimit.toString());
    const creditPeriodDays = supplier.creditPeriodDays;

    let totalOpenCommitments = new Decimal(0);
    for (const order of openOrders) {
      totalOpenCommitments = totalOpenCommitments.plus(order.grandTotal.toString());
    }

    const availableCredit = creditLimit.minus(totalOpenCommitments);
    const isCreditExceeded = creditLimit.greaterThan(0) && totalOpenCommitments.greaterThan(creditLimit);

    let creditUtilizationPercent = 0;
    if (creditLimit.greaterThan(0)) {
      creditUtilizationPercent = totalOpenCommitments
        .dividedBy(creditLimit)
        .times(100)
        .toDecimalPlaces(2)
        .toNumber();
    }

    return {
      supplierId: supplierId.toString(),
      creditLimit: creditLimit.toFixed(4),
      creditPeriodDays,
      totalOpenCommitments: totalOpenCommitments.toFixed(4),
      availableCredit: availableCredit.toFixed(4),
      isCreditExceeded,
      creditUtilizationPercent,
      unpaidInvoicesTotal: '0.0000',
      pendingDeliveriesTotal: totalOpenCommitments.toFixed(4),
    };
  }

  /**
   * Evaluates if a proposed purchase commitment will breach the approved credit limit
   */
  async checkCreditLimitBeforeOrder(
    supplierId: bigint,
    companyId: bigint,
    newOrderAmount: Decimal
  ): Promise<{
    allowed: boolean;
    isWarning: boolean;
    currentExposure: Decimal;
    remainingCredit: Decimal;
    variance: Decimal;
    message?: string;
  }> {
    const exposure = await this.getCreditExposure(supplierId, companyId);
    const creditLimit = new Decimal(exposure.creditLimit);
    const currentExposure = new Decimal(exposure.totalOpenCommitments);
    const projectedExposure = currentExposure.plus(newOrderAmount);
    const remainingCredit = creditLimit.minus(currentExposure);
    const variance = projectedExposure.minus(creditLimit);

    if (creditLimit.isZero()) {
      return {
        allowed: true,
        isWarning: false,
        currentExposure,
        remainingCredit: new Decimal(0),
        variance: new Decimal(0),
      };
    }

    const isBreached = projectedExposure.greaterThan(creditLimit);

    return {
      allowed: !isBreached,
      isWarning: isBreached,
      currentExposure,
      remainingCredit,
      variance: variance.greaterThan(0) ? variance : new Decimal(0),
      message: isBreached
        ? `Order of ${newOrderAmount.toFixed(2)} exceeds supplier credit limit by ${variance.toFixed(2)} (Limit: ${creditLimit.toFixed(2)}, Current: ${currentExposure.toFixed(2)})`
        : undefined,
    };
  }
}


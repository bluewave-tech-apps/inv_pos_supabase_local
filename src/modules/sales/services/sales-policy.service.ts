/**
 * Sales Policy & Sales Type Resolution Service
 * Feature: 016-sales-management (T021)
 * Precedence: (Channel + SalesType) > Channel Default > SalesType Default > Company Default > System Fallback
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { salesAuthService } from './sales-auth.service';
import { salesAuditService } from './sales-audit.service';
import type {
  InvoiceIssuancePolicy,
  StockReservationPolicy,
  InsufficientStockPolicy,
  PaymentEnforcementPolicy,
} from '../types/sales.types';

export interface ResolvedSalesPolicy {
  policyId: string | null;
  policyName: string;
  resolutionSource: 'CHANNEL_AND_TYPE' | 'CHANNEL_DEFAULT' | 'TYPE_DEFAULT' | 'COMPANY_DEFAULT' | 'SYSTEM_FALLBACK';
  salesChannelId: string | null;
  salesTypeId: string | null;
  salesTypeCode: string | null;
  requiresCustomer: boolean;
  requiresCreditCheck: boolean;
  defaultPaymentTermsDays: number;
  allowPartialFulfillment: boolean;
  allowPartialPayment: boolean;
  allowMultipleInvoices: boolean;
  invoiceIssuancePolicy: InvoiceIssuancePolicy;
  stockReservationPolicy: StockReservationPolicy;
  insufficientStockPolicy: InsufficientStockPolicy;
  paymentEnforcementPolicy: PaymentEnforcementPolicy;
  minimumDepositPercent: string;
  reservationExpiryMinutes: number;
  allowBackorders: boolean;
  allowSplitFulfillment: boolean;
  requiresManagerApprovalForDiscount: boolean;
  maxUnapprovedDiscountPercent: string;
}

export class SalesPolicyService {
  /**
   * Resolve effective operational policy with explicit hierarchy.
   */
  async resolveEffectivePolicy(
    input: {
      companyId: string | bigint;
      salesChannelId?: string | null;
      salesTypeId?: string | bigint | null;
      salesTypeCode?: string | null;
    },
    tx?: Prisma.TransactionClient
  ): Promise<ResolvedSalesPolicy> {
    const db = tx ?? prisma;
    const companyId = BigInt(input.companyId);
    const salesChannelId = input.salesChannelId ?? null;

    let salesType = input.salesTypeId
      ? await db.salesType.findFirst({
          where: { id: BigInt(input.salesTypeId), companyId, isActive: true },
        })
      : input.salesTypeCode
        ? await db.salesType.findFirst({
            where: { companyId, code: input.salesTypeCode, isActive: true },
          })
        : null;

    // Fallback to CASH sales type if exists when not explicitly chosen
    if (!salesType && !input.salesTypeId && !input.salesTypeCode) {
      salesType = await db.salesType.findFirst({
        where: { companyId, code: 'CASH', isActive: true },
      });
    }

    const salesTypeId = salesType?.id ?? null;

    // Fetch candidate policies for this company (bounded small set)
    const candidates = await db.salesPolicy.findMany({
      where: {
        companyId,
        OR: [
          ...(salesChannelId && salesTypeId ? [{ salesChannelId, salesTypeId }] : []),
          ...(salesChannelId ? [{ salesChannelId, salesTypeId: null }] : []),
          ...(salesTypeId ? [{ salesChannelId: null, salesTypeId }] : []),
          { salesChannelId: null, salesTypeId: null },
        ],
      },
    });

    const channelAndType = salesChannelId && salesTypeId
      ? candidates.find((p) => p.salesChannelId === salesChannelId && p.salesTypeId === salesTypeId)
      : undefined;
    const channelDefault = salesChannelId
      ? candidates.find((p) => p.salesChannelId === salesChannelId && p.salesTypeId === null)
      : undefined;
    const typeDefault = salesTypeId
      ? candidates.find((p) => p.salesChannelId === null && p.salesTypeId === salesTypeId)
      : undefined;
    const companyDefault = candidates.find(
      (p) => p.salesChannelId === null && p.salesTypeId === null
    );

    const chosen = channelAndType ?? channelDefault ?? typeDefault ?? companyDefault ?? null;
    const resolutionSource: ResolvedSalesPolicy['resolutionSource'] = channelAndType
      ? 'CHANNEL_AND_TYPE'
      : channelDefault
        ? 'CHANNEL_DEFAULT'
        : typeDefault
          ? 'TYPE_DEFAULT'
          : companyDefault
            ? 'COMPANY_DEFAULT'
            : 'SYSTEM_FALLBACK';

    return {
      policyId: chosen ? chosen.id.toString() : null,
      policyName: chosen?.policyName ?? 'System Fallback Policy',
      resolutionSource,
      salesChannelId,
      salesTypeId: salesType ? salesType.id.toString() : null,
      salesTypeCode: salesType?.code ?? null,
      requiresCustomer: salesType?.requiresCustomer ?? true,
      requiresCreditCheck: salesType?.requiresCreditCheck ?? false,
      defaultPaymentTermsDays: salesType?.defaultPaymentTermsDays ?? 0,
      allowPartialFulfillment: salesType?.allowPartialFulfillment ?? true,
      allowPartialPayment: salesType?.allowPartialPayment ?? true,
      allowMultipleInvoices: salesType?.allowMultipleInvoices ?? true,
      invoiceIssuancePolicy: (chosen?.invoiceIssuancePolicy ?? 'ON_GOODS_DISPATCH') as InvoiceIssuancePolicy,
      stockReservationPolicy: (chosen?.stockReservationPolicy ?? 'ON_ORDER_CONFIRMATION') as StockReservationPolicy,
      insufficientStockPolicy: (chosen?.insufficientStockPolicy ?? 'REJECT_ORDER') as InsufficientStockPolicy,
      paymentEnforcementPolicy: (chosen?.paymentEnforcementPolicy ?? 'PAYMENT_BEFORE_DISPATCH') as PaymentEnforcementPolicy,
      minimumDepositPercent: chosen ? chosen.minimumDepositPercent.toString() : '0.00',
      reservationExpiryMinutes: chosen?.reservationExpiryMinutes ?? 1440,
      allowBackorders: chosen?.allowBackorders ?? false,
      allowSplitFulfillment: chosen?.allowSplitFulfillment ?? true,
      requiresManagerApprovalForDiscount: chosen?.requiresManagerApprovalForDiscount ?? true,
      maxUnapprovedDiscountPercent: chosen ? chosen.maxUnapprovedDiscountPercent.toString() : '10.00',
    };
  }

  async listSalesTypes(companyId: string | bigint) {
    const rows = await prisma.salesType.findMany({
      where: { companyId: BigInt(companyId) },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      code: r.code,
      name: r.name,
      description: r.description,
      requiresCustomer: r.requiresCustomer,
      requiresCreditCheck: r.requiresCreditCheck,
      defaultPaymentTermsDays: r.defaultPaymentTermsDays,
      allowPartialFulfillment: r.allowPartialFulfillment,
      allowPartialPayment: r.allowPartialPayment,
      allowMultipleInvoices: r.allowMultipleInvoices,
      isActive: r.isActive,
    }));
  }

  async listPolicies(companyId: string | bigint) {
    const rows = await prisma.salesPolicy.findMany({
      where: { companyId: BigInt(companyId) },
      include: { salesType: true, salesChannel: true },
      orderBy: [{ createdAt: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      salesChannelId: r.salesChannelId,
      salesChannelName: r.salesChannel?.name ?? null,
      salesTypeId: r.salesTypeId ? r.salesTypeId.toString() : null,
      salesTypeCode: r.salesType?.code ?? null,
      salesTypeName: r.salesType?.name ?? null,
      policyName: r.policyName,
      invoiceIssuancePolicy: r.invoiceIssuancePolicy,
      stockReservationPolicy: r.stockReservationPolicy,
      insufficientStockPolicy: r.insufficientStockPolicy,
      paymentEnforcementPolicy: r.paymentEnforcementPolicy,
      minimumDepositPercent: r.minimumDepositPercent.toString(),
      reservationExpiryMinutes: r.reservationExpiryMinutes,
      allowBackorders: r.allowBackorders,
      allowSplitFulfillment: r.allowSplitFulfillment,
      requiresManagerApprovalForDiscount: r.requiresManagerApprovalForDiscount,
      maxUnapprovedDiscountPercent: r.maxUnapprovedDiscountPercent.toString(),
    }));
  }

  async upsertPolicy(input: {
    companyId: string | bigint;
    actorEmployeeId?: string | bigint | null;
    salesChannelId?: string | null;
    salesTypeId?: string | bigint | null;
    policyName: string;
    invoiceIssuancePolicy: InvoiceIssuancePolicy;
    stockReservationPolicy: StockReservationPolicy;
    insufficientStockPolicy: InsufficientStockPolicy;
    paymentEnforcementPolicy: PaymentEnforcementPolicy;
    minimumDepositPercent?: number;
    reservationExpiryMinutes?: number;
    allowBackorders?: boolean;
    allowSplitFulfillment?: boolean;
    requiresManagerApprovalForDiscount?: boolean;
    maxUnapprovedDiscountPercent?: number;
  }) {
    if (input.actorEmployeeId) {
      await salesAuthService.assertAuthorized({
        companyId: input.companyId,
        employeeId: input.actorEmployeeId,
        requiredPermission: 'sales.settings.policies.manage',
      });
    }

    const companyId = BigInt(input.companyId);
    const salesChannelId = input.salesChannelId ?? null;
    const salesTypeId = input.salesTypeId ? BigInt(input.salesTypeId) : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.salesPolicy.findFirst({
        where: { companyId, salesChannelId, salesTypeId },
      });

      const payload = {
        policyName: input.policyName,
        invoiceIssuancePolicy: input.invoiceIssuancePolicy,
        stockReservationPolicy: input.stockReservationPolicy,
        insufficientStockPolicy: input.insufficientStockPolicy,
        paymentEnforcementPolicy: input.paymentEnforcementPolicy,
        minimumDepositPercent: input.minimumDepositPercent ?? 0,
        reservationExpiryMinutes: input.reservationExpiryMinutes ?? 1440,
        allowBackorders: input.allowBackorders ?? false,
        allowSplitFulfillment: input.allowSplitFulfillment ?? true,
        requiresManagerApprovalForDiscount: input.requiresManagerApprovalForDiscount ?? true,
        maxUnapprovedDiscountPercent: input.maxUnapprovedDiscountPercent ?? 10,
      };

      const saved = existing
        ? await tx.salesPolicy.update({ where: { id: existing.id }, data: payload })
        : await tx.salesPolicy.create({
            data: { companyId, salesChannelId, salesTypeId, ...payload },
          });

      await salesAuditService.recordInTx(tx, {
        companyId,
        entityName: 'SalesPolicy',
        entityId: saved.id,
        action: existing ? 'UPDATE' : 'CREATE',
        employeeId: input.actorEmployeeId,
        previousState: existing ? { policyName: existing.policyName } : null,
        newState: { policyName: saved.policyName, salesChannelId, salesTypeId: salesTypeId?.toString() ?? null },
      });

      return saved;
    });
  }
}

export const salesPolicyService = new SalesPolicyService();

/**
 * Purchasing Settings Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/purchasing-settings.api
 */

import { createServerFn } from '@tanstack/react-start';
import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  UpdatePurchasingSettingsSchema,
  type PurchasingSettingsInput,
} from '../schemas/purchasing-settings.schema';

/**
 * Get purchasing settings for tenant company (read-only; returns defaults if not yet initialized)
 */
export const getPurchasingSettingsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.settings', 'purchasing.dashboard.view', 'purchasing.orders.view'],
    });
    const companyId = ctx.companyId;

    const settings = await prisma.purchasingSettings.findUnique({
      where: { companyId },
    });

    if (!settings) {
      return {
        id: '0',
        companyId: companyId.toString(),
        poNumberPrefix: 'PO',
        receiptNumberPrefix: 'GRN',
        reversalNumberPrefix: 'REV',
        allowPartialReceiving: true,
        overReceivingPolicy: 'STRICT_PROHIBIT',
        overReceivingTolerancePercent: '0.0000',
        requireReceiptApproval: false,
        defaultPaymentTerms: 'Net 30 Days',
      };
    }

    return {
      id: settings.id.toString(),
      companyId: settings.companyId.toString(),
      poNumberPrefix: settings.poNumberPrefix,
      receiptNumberPrefix: settings.receiptNumberPrefix,
      reversalNumberPrefix: settings.reversalNumberPrefix,
      allowPartialReceiving: settings.allowPartialReceiving,
      overReceivingPolicy: settings.overReceivingPolicy,
      overReceivingTolerancePercent: new Decimal(
        settings.overReceivingTolerancePercent.toString()
      ).toFixed(4),
      requireReceiptApproval: settings.requireReceiptApproval,
      defaultPaymentTerms: settings.defaultPaymentTerms,
    };
  }
);

/**
 * Update purchasing settings
 */
export const updatePurchasingSettingsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => UpdatePurchasingSettingsSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['purchasing.settings.manage', 'purchasing.settings'],
    });
    const companyId = ctx.companyId;

    const updated = await prisma.purchasingSettings.upsert({
      where: { companyId },
      update: {
        poNumberPrefix: data.poNumberPrefix,
        receiptNumberPrefix: data.receiptNumberPrefix,
        reversalNumberPrefix: data.reversalNumberPrefix,
        allowPartialReceiving: data.allowPartialReceiving,
        overReceivingPolicy: data.overReceivingPolicy as any,
        overReceivingTolerancePercent: data.overReceivingTolerancePercent
          ? new Decimal(data.overReceivingTolerancePercent)
          : undefined,
        requireReceiptApproval: data.requireReceiptApproval,
        defaultPaymentTerms: data.defaultPaymentTerms,
      },
      create: {
        companyId,
        poNumberPrefix: data.poNumberPrefix || 'PO',
        receiptNumberPrefix: data.receiptNumberPrefix || 'GRN',
        reversalNumberPrefix: data.reversalNumberPrefix || 'REV',
        allowPartialReceiving: data.allowPartialReceiving ?? true,
        overReceivingPolicy: (data.overReceivingPolicy as any) || 'STRICT_PROHIBIT',
        overReceivingTolerancePercent: data.overReceivingTolerancePercent
          ? new Decimal(data.overReceivingTolerancePercent)
          : new Decimal('0.0000'),
        requireReceiptApproval: data.requireReceiptApproval ?? false,
        defaultPaymentTerms: data.defaultPaymentTerms || null,
      },
    });

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      poNumberPrefix: updated.poNumberPrefix,
      receiptNumberPrefix: updated.receiptNumberPrefix,
      reversalNumberPrefix: updated.reversalNumberPrefix,
      allowPartialReceiving: updated.allowPartialReceiving,
      overReceivingPolicy: updated.overReceivingPolicy,
      overReceivingTolerancePercent: new Decimal(
        updated.overReceivingTolerancePercent.toString()
      ).toFixed(4),
      requireReceiptApproval: updated.requireReceiptApproval,
      defaultPaymentTerms: updated.defaultPaymentTerms,
    };
  });


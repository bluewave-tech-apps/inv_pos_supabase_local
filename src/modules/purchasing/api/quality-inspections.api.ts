/**
 * Quality Inspection Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/quality-inspections.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { AuthGuardError, requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { QualityInspectionService } from '../services/quality-inspection.service';
import { QualityInspectionSchema } from '../schemas/quality-inspection.schema';

const getQaService = () => new QualityInspectionService();

/**
 * Record a line quality inspection with 5-way quantity classification
 */
export const recordLineInspectionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => QualityInspectionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.inspect',
      isMutation: true,
    });
    return await getQaService().recordLineInspection(
      data,
      ctx.employeeId.toString()
    );
  });

/**
 * Get inspections for a specific receipt line
 */
export const getLineInspectionsServerFn = createServerFn({ method: 'GET' })
  .validator((lineId: unknown) => z.string().min(1).parse(lineId))
  .handler(async ({ data: lineId }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.view',
    });
    const line = await prisma.purchaseReceiptLine.findFirst({
      where: { id: BigInt(lineId), purchaseReceipt: { companyId: ctx.companyId } },
      select: { id: true },
    });
    if (!line) {
      throw new AuthGuardError('FORBIDDEN: Receipt line not found in your company.', 403, 'FORBIDDEN');
    }
    return await getQaService().getLineInspections(lineId);
  });

/**
 * Get all quality inspection history for a purchase receipt
 */
export const getReceiptInspectionsServerFn = createServerFn({ method: 'GET' })
  .validator((receiptId: unknown) => z.string().min(1).parse(receiptId))
  .handler(async ({ data: receiptId }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'purchasing.receipt.view',
    });
    const receipt = await prisma.purchaseReceipt.findFirst({
      where: { id: BigInt(receiptId), companyId: ctx.companyId },
      select: { id: true },
    });
    if (!receipt) {
      throw new AuthGuardError('FORBIDDEN: Purchase receipt not found in your company.', 403, 'FORBIDDEN');
    }
    return await getQaService().getReceiptInspections(receiptId);
  });


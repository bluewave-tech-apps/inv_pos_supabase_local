/**
 * Quality Inspection Server Functions & API
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/api/quality-inspections.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { QualityInspectionService } from '../services/quality-inspection.service';
import { QualityInspectionSchema } from '../schemas/quality-inspection.schema';

const getQaService = () => new QualityInspectionService();

/**
 * Record a line quality inspection with 5-way quantity classification
 */
export const recordLineInspectionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => QualityInspectionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await getQaService().recordLineInspection(
      data,
      ctx.employeeId ? ctx.employeeId.toString() : undefined
    );
  });

/**
 * Get inspections for a specific receipt line
 */
export const getLineInspectionsServerFn = createServerFn({ method: 'GET' })
  .validator((lineId: unknown) => z.string().min(1).parse(lineId))
  .handler(async ({ data: lineId }) => {
    return await getQaService().getLineInspections(lineId);
  });

/**
 * Get all quality inspection history for a purchase receipt
 */
export const getReceiptInspectionsServerFn = createServerFn({ method: 'GET' })
  .validator((receiptId: unknown) => z.string().min(1).parse(receiptId))
  .handler(async ({ data: receiptId }) => {
    return await getQaService().getReceiptInspections(receiptId);
  });


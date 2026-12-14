/**
 * Supplier Performance Evaluations Server Functions & API
 * Feature: 009-supplier-management (US8: T073)
 * @module modules/suppliers/api/supplier-evaluations.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierEvaluationService } from '../services/supplier-evaluation.service';
import {
  CreateEvaluationSchema,
  ApproveEvaluationSchema,
} from '../schemas/supplier-evaluation.schema';

const getEvaluationService = () => new SupplierEvaluationService();

const ScorecardQuerySchema = z.object({
  supplierId: z.string().min(1),
  periodStart: z.string().min(1),
  periodEnd: z.string().min(1),
});

/**
 * Calculate automated scorecard from historical receipts
 */
export const calculateAutomatedScorecardServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ScorecardQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.evaluation.view',
      'suppliers.evaluation.manage',
      'suppliers.supplier.view',
    ]);
    return await getEvaluationService().calculateAutomatedScorecard(
      parseBigIntId(data.supplierId, 'supplierId'),
      ctx.companyId,
      {
        periodStart: new Date(data.periodStart),
        periodEnd: new Date(data.periodEnd),
      }
    );
  });

/**
 * Save computed automated scorecard to database and update vendor rating
 */
export const saveAutomatedScorecardServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ScorecardQuerySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.evaluation.manage', {
      isMutation: true,
    });
    return await getEvaluationService().saveAutomatedScorecard(
      parseBigIntId(data.supplierId, 'supplierId'),
      ctx.companyId,
      {
        periodStart: new Date(data.periodStart),
        periodEnd: new Date(data.periodEnd),
      },
      ctx.employeeId
    );
  });

/**
 * Create a structured manual periodic evaluation
 */
export const createManualEvaluationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateEvaluationSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.evaluation.manage', {
      isMutation: true,
    });
    return await getEvaluationService().createManualEvaluation(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * Approve or reject a supplier evaluation
 */
export const approveEvaluationServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => ApproveEvaluationSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedSupplierContext('suppliers.evaluation.manage', {
      isMutation: true,
    });
    return await getEvaluationService().approveEvaluation(data, {
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
    });
  });

/**
 * List all historical evaluations for a supplier
 */
export const listSupplierEvaluationsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.evaluation.view',
      'suppliers.evaluation.manage',
      'suppliers.supplier.view',
    ]);
    return await getEvaluationService().listSupplierEvaluations(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });


/**
 * Server Functions for Manager Delivery Review Queue
 * Feature: 020-fulfillment-shipment-management
 * Task: T056
 * @module modules/fulfillment/api/delivery-review.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { serializeForClient } from '@/lib/serialization/serialize-prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { ReviewDeliveryOutcomeSchema } from '../schemas/delivery-pod-review.schema';

export const reviewDeliveryOutcomeFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: ReviewDeliveryOutcomeSchema,
      reviewerEmployeeId: z.string().min(1).optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { deliveryReviewService } = await import('../services/delivery-review.service');
    const result = await deliveryReviewService.reviewDeliveryOutcome(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(result);
  });

export const listPendingReviewsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      branchId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    const { deliveryReviewService } = await import('../services/delivery-review.service');
    const reviews = await deliveryReviewService.listPendingReviews(
      ctx.companyId.toString(),
      payload.branchId
    );
    return serializeForClient(reviews);
  });

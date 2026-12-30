/**
 * Server Functions for Proof of Delivery (POD) & Cancellation
 * Feature: 020-fulfillment-shipment-management
 * Task: T056
 * @module modules/fulfillment/api/delivery-pod.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { serializeForClient } from '@/lib/serialization/serialize-prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import {
  SubmitProofOfDeliverySchema,
  RecordDeliveryFailureSchema,
  CancelShipmentSchema,
} from '../schemas/delivery-pod-review.schema';

export const submitProofOfDeliveryFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: SubmitProofOfDeliverySchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    const result = await deliveryPodService.submitProofOfDelivery(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(result);
  });

export const recordDeliveryFailureFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: RecordDeliveryFailureSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.dispatch',
      isMutation: true,
    });
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    const result = await deliveryPodService.recordDeliveryFailure(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(result);
  });

export const getSignedPodMediaUrlFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      storagePath: z.string().min(1),
      expiresInSeconds: z.number().int().min(10).max(900).optional().default(300),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.view',
    });
    if (payload.storagePath.includes('..')) {
      throw new Error('FORBIDDEN: Invalid POD storage path');
    }
    const podRecord = await prisma.proofOfDelivery.findFirst({
      where: {
        shipment: { companyId: ctx.companyId },
        OR: [
          { signatureAssetUrl: payload.storagePath },
          { photoAssetUrl: payload.storagePath },
        ],
      },
      select: { id: true },
    });
    if (!podRecord) {
      throw new Error('FORBIDDEN: POD media not found in your company');
    }
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    return await deliveryPodService.generateSignedMediaUrl(
      payload.storagePath,
      payload.expiresInSeconds
    );
  });

export const cancelShipmentFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CancelShipmentSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'sales.fulfillment.cancel',
      isMutation: true,
    });
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    const result = await deliveryPodService.cancelShipment(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
    return serializeForClient(result);
  });

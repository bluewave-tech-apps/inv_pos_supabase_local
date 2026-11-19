/**
 * Server Functions for Proof of Delivery (POD) & Cancellation
 * Feature: 020-fulfillment-shipment-management
 * Task: T056
 * @module modules/fulfillment/api/delivery-pod.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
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
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    return await deliveryPodService.submitProofOfDelivery(
      payload.data,
      payload.actorEmployeeId
    );
  });

export const recordDeliveryFailureFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: RecordDeliveryFailureSchema,
      actorEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    return await deliveryPodService.recordDeliveryFailure(
      payload.data,
      payload.actorEmployeeId
    );
  });

export const getSignedPodMediaUrlFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      storagePath: z.string().min(1),
      expiresInSeconds: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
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
    const { deliveryPodService } = await import('../services/delivery-pod.service');
    return await deliveryPodService.cancelShipment(
      payload.data,
      payload.actorEmployeeId
    );
  });

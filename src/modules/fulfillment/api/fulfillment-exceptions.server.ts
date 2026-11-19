/**
 * Server Functions for Fulfillment Exceptions Handling
 * Feature: 020-fulfillment-shipment-management
 * Task: T056
 * @module modules/fulfillment/api/fulfillment-exceptions.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  CreateFulfillmentExceptionSchema,
  ResolveFulfillmentExceptionSchema,
} from '../schemas/delivery-pod-review.schema';

export const createFulfillmentExceptionFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: CreateFulfillmentExceptionSchema,
      reporterEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { fulfillmentExceptionService } = await import(
      '../services/fulfillment-exception.service'
    );
    return await fulfillmentExceptionService.createException(
      payload.data,
      payload.reporterEmployeeId
    );
  });

export const resolveFulfillmentExceptionFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: ResolveFulfillmentExceptionSchema,
      resolverEmployeeId: z.string().min(1),
    })
  )
  .handler(async ({ data: payload }) => {
    const { fulfillmentExceptionService } = await import(
      '../services/fulfillment-exception.service'
    );
    return await fulfillmentExceptionService.resolveException(
      payload.data,
      payload.resolverEmployeeId
    );
  });

export const listFulfillmentExceptionsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      fulfillmentId: z.string().optional(),
      status: z.any().optional(),
      exceptionType: z.any().optional(),
      severity: z.any().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { fulfillmentExceptionService } = await import(
      '../services/fulfillment-exception.service'
    );
    return await fulfillmentExceptionService.listExceptions(payload);
  });

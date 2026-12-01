/**
 * Server Functions for Fulfillment Exceptions Handling
 * Feature: 020-fulfillment-shipment-management
 * Task: T056
 * @module modules/fulfillment/api/fulfillment-exceptions.server
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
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
    const ctx = await requireAuthenticatedContext();
    const { fulfillmentExceptionService } = await import(
      '../services/fulfillment-exception.service'
    );
    return await fulfillmentExceptionService.createException(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const resolveFulfillmentExceptionFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: ResolveFulfillmentExceptionSchema,
      resolverEmployeeId: z.string().min(1).optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { fulfillmentExceptionService } = await import(
      '../services/fulfillment-exception.service'
    );
    return await fulfillmentExceptionService.resolveException(
      { ...payload.data, companyId: ctx.companyId.toString() },
      ctx.employeeId.toString()
    );
  });

export const listFulfillmentExceptionsFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1).optional(),
      fulfillmentId: z.string().optional(),
      status: z.any().optional(),
      exceptionType: z.any().optional(),
      severity: z.any().optional(),
      limit: z.number().optional(),
      offset: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    const { fulfillmentExceptionService } = await import(
      '../services/fulfillment-exception.service'
    );
    return await fulfillmentExceptionService.listExceptions({
      ...payload,
      companyId: ctx.companyId.toString(),
    });
  });

/**
 * TanStack Start Server Functions for Customer Credit Management
 * Feature: 018-customer-management (T053)
 */

import { createServerFn } from '@tanstack/react-start';
import {
  ApproveCreditLimitSchema,
  CreditHoldInputSchema,
  CreditReleaseInputSchema,
  UpdateCreditProfileInputSchema,
} from '../schemas/customer.schema';
import { serializeJsonSafe } from '../utils/customer-api-response';

export const getCustomerCreditProfileFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerCreditService } = await import('../services/customer-credit.service');
    const ctx = await requireAuthorizedCustomerContext('customers.credit.view');
    const [exposure, history] = await Promise.all([
      customerCreditService.getCreditExposure(ctx.companyId, data.customerId),
      customerCreditService.listCreditLimitHistory(ctx.companyId, data.customerId),
    ]);
    return serializeJsonSafe({ exposure, history });
  });

export const updateCustomerCreditProfileFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: UpdateCreditProfileInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerCreditService } = await import('../services/customer-credit.service');
    const ctx = await requireAuthorizedCustomerContext('customers.credit.update');
    const exposure = await customerCreditService.updateCreditProfile(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(exposure);
  });

export const decideCreditLimitApprovalFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: ApproveCreditLimitSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerCreditService } = await import('../services/customer-credit.service');
    const ctx = await requireAuthorizedCustomerContext('customers.credit.approve');
    const exposure = await customerCreditService.decideCreditLimitApproval(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(exposure);
  });

export const placeCustomerCreditHoldFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: CreditHoldInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerCreditService } = await import('../services/customer-credit.service');
    const ctx = await requireAuthorizedCustomerContext('customers.credit.hold');
    const exposure = await customerCreditService.placeCreditHold(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(exposure);
  });

export const releaseCustomerCreditHoldFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: CreditReleaseInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerCreditService } = await import('../services/customer-credit.service');
    const ctx = await requireAuthorizedCustomerContext('customers.credit.release');
    const exposure = await customerCreditService.releaseCreditHold(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(exposure);
  });

export const listPendingCreditApprovalsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthorizedCustomerContext } = await import(
    '../utils/customer-request-guard.server'
  );
  const { customerCreditService } = await import('../services/customer-credit.service');
  const ctx = await requireAuthorizedCustomerContext('customers.credit.approve');
  const items = await customerCreditService.listPendingCreditApprovals(ctx.companyId);
  return serializeJsonSafe(items);
});

export const listCustomerCreditHoldsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthorizedCustomerContext } = await import(
    '../utils/customer-request-guard.server'
  );
  const { customerCreditService } = await import('../services/customer-credit.service');
  const ctx = await requireAuthorizedCustomerContext('customers.credit.view');
  const items = await customerCreditService.listCreditHolds(ctx.companyId);
  return serializeJsonSafe(items);
});

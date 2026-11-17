/**
 * TanStack Start Server Functions for Core Customer Management & Settings
 * Feature: 018-customer-management (T022, T029, T038)
 */

import { createServerFn } from '@tanstack/react-start';
import {
  ChangeCustomerStatusInputSchema,
  CreateCustomerInputSchema,
  CustomerApprovalDecisionSchema,
  CustomerListQuerySchema,
  CustomerSettingsInputSchema,
  PosCustomerSearchQuerySchema,
  UpdateCustomerInputSchema,
} from '../schemas/customer.schema';
import { serializeJsonSafe } from '../utils/customer-api-response';

export const listCustomersFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => CustomerListQuerySchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');
    const ctx = await requireAuthorizedCustomerContext('customers.view');
    const result = await customerService.listCustomers(ctx.companyId, data);
    return serializeJsonSafe(result);
  });

export const searchCustomersForPosFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => PosCustomerSearchQuerySchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');
    const ctx = await requireAuthorizedCustomerContext('customers.pos.select');
    const result = await customerService.searchCustomersForPos(ctx.companyId, data);
    return serializeJsonSafe(result);
  });

export const getCustomerFn = createServerFn({ method: 'GET' })
  .validator((data: { customerId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');
    const ctx = await requireAuthorizedCustomerContext('customers.view');
    const result = await customerService.getCustomerById(ctx.companyId, data.customerId);
    return serializeJsonSafe(result);
  });

export const createCustomerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateCustomerInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');
    const ctx = await requireAuthorizedCustomerContext('customers.create');
    const result = await customerService.createCustomer(ctx.companyId, data, ctx.employeeId);
    return serializeJsonSafe(result);
  });

export const updateCustomerFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: UpdateCustomerInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');
    const ctx = await requireAuthorizedCustomerContext('customers.update');
    const result = await customerService.updateCustomer(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const changeCustomerStatusFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: ChangeCustomerStatusInputSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');

    const permMap: Record<string, string> = {
      ACTIVATE: 'customers.activate',
      DEACTIVATE: 'customers.deactivate',
      BLOCK: 'customers.block',
      UNBLOCK: 'customers.unblock',
      ARCHIVE: 'customers.archive',
    };
    const requiredPerm = permMap[data.payload.action] ?? 'customers.update';
    const ctx = await requireAuthorizedCustomerContext(requiredPerm);
    const result = await customerService.changeCustomerStatus(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const decideCustomerApprovalFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: CustomerApprovalDecisionSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerService } = await import('../services/customer.service');
    const requiredPerm =
      data.payload.decision === 'APPROVE' ? 'customers.approve' : 'customers.reject';
    const ctx = await requireAuthorizedCustomerContext(requiredPerm);
    const result = await customerService.decideCustomerApproval(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const getCustomerSettingsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthorizedCustomerContext } = await import(
    '../utils/customer-request-guard.server'
  );
  const { customerSettingsService } = await import('../services/customer-settings.service');
  const ctx = await requireAuthorizedCustomerContext('customers.settings.view');
  const result = await customerSettingsService.getSettings(ctx.companyId);
  return serializeJsonSafe(result);
});

export const updateCustomerSettingsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CustomerSettingsInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerSettingsService } = await import('../services/customer-settings.service');
    const ctx = await requireAuthorizedCustomerContext('customers.settings.manage');
    const result = await customerSettingsService.updateSettings(
      ctx.companyId,
      ctx.employeeId,
      data
    );
    return serializeJsonSafe(result);
  });

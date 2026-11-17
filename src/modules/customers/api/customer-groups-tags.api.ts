/**
 * TanStack Start Server Functions for Customer Groups & Tags
 * Feature: 018-customer-management (T034)
 */

import { createServerFn } from '@tanstack/react-start';
import {
  AssignCustomerGroupSchema,
  AssignCustomerTagsSchema,
  CustomerGroupInputSchema,
  CustomerTagInputSchema,
} from '../schemas/customer.schema';
import { serializeJsonSafe } from '../utils/customer-api-response';

export const listCustomerGroupsFn = createServerFn({ method: 'GET' })
  .validator((data?: { onlyActive?: boolean; search?: string }) => data ?? {})
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
    const result = await customerGroupService.listGroups(ctx.companyId, data);
    return serializeJsonSafe(result);
  });

export const getCustomerGroupFn = createServerFn({ method: 'GET' })
  .validator((data: { groupId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
    const result = await customerGroupService.getGroupById(ctx.companyId, data.groupId);
    return serializeJsonSafe(result);
  });

export const createCustomerGroupFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CustomerGroupInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.manage');
    const result = await customerGroupService.createGroup(ctx.companyId, data, ctx.employeeId);
    return serializeJsonSafe(result);
  });

export const updateCustomerGroupFn = createServerFn({ method: 'POST' })
  .validator((data: { groupId: string; payload: unknown }) => ({
    groupId: data.groupId,
    payload: CustomerGroupInputSchema.partial().parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.manage');
    const result = await customerGroupService.updateGroup(
      ctx.companyId,
      data.groupId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const deleteCustomerGroupFn = createServerFn({ method: 'POST' })
  .validator((data: { groupId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.manage');
    await customerGroupService.deleteGroup(ctx.companyId, data.groupId, ctx.employeeId);
    return { ok: true };
  });

export const assignCustomerToGroupFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: AssignCustomerGroupSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.assign');
    const result = await customerGroupService.assignCustomerToGroup(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const listGroupCustomersFn = createServerFn({ method: 'GET' })
  .validator((data: { groupId: string; page?: number; pageSize?: number }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerGroupService } = await import('../services/customer-group.service');
    const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
    const result = await customerGroupService.listGroupCustomers(
      ctx.companyId,
      data.groupId,
      data.page ?? 1,
      data.pageSize ?? 25
    );
    return serializeJsonSafe(result);
  });

export const listPriceListOptionsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { requireAuthorizedCustomerContext } = await import(
    '../utils/customer-request-guard.server'
  );
  const { prisma } = await import('@/lib/db/prisma');
  const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
  const lists = await prisma.priceList.findMany({
    where: { companyId: ctx.companyId, status: { in: ['ACTIVE', 'DRAFT'] } },
    select: { id: true, code: true, name: true },
    orderBy: [{ name: 'asc' }],
    take: 200,
  });
  return lists.map((pl) => ({ id: pl.id.toString(), code: pl.code, name: pl.name }));
});

export const listCustomerTagsFn = createServerFn({ method: 'GET' })
  .validator((data?: { onlyActive?: boolean; search?: string }) => data ?? {})
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerTagService } = await import('../services/customer-tag.service');
    const ctx = await requireAuthorizedCustomerContext('customers.tags.view');
    const result = await customerTagService.listTags(ctx.companyId, data);
    return serializeJsonSafe(result);
  });

export const createCustomerTagFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CustomerTagInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerTagService } = await import('../services/customer-tag.service');
    const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
    const result = await customerTagService.createTag(ctx.companyId, data, ctx.employeeId);
    return serializeJsonSafe(result);
  });

export const updateCustomerTagFn = createServerFn({ method: 'POST' })
  .validator((data: { tagId: string; payload: unknown }) => ({
    tagId: data.tagId,
    payload: CustomerTagInputSchema.partial().parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerTagService } = await import('../services/customer-tag.service');
    const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
    const result = await customerTagService.updateTag(
      ctx.companyId,
      data.tagId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const assignCustomerTagsFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; payload: unknown }) => ({
    customerId: data.customerId,
    payload: AssignCustomerTagsSchema.parse(data.payload),
  }))
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerTagService } = await import('../services/customer-tag.service');
    const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
    const result = await customerTagService.assignTagsToCustomer(
      ctx.companyId,
      data.customerId,
      data.payload,
      ctx.employeeId
    );
    return serializeJsonSafe(result);
  });

export const removeCustomerTagFn = createServerFn({ method: 'POST' })
  .validator((data: { customerId: string; tagId: string }) => data)
  .handler(async ({ data }) => {
    const { requireAuthorizedCustomerContext } = await import(
      '../utils/customer-request-guard.server'
    );
    const { customerTagService } = await import('../services/customer-tag.service');
    const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
    await customerTagService.removeTagFromCustomer(
      ctx.companyId,
      data.customerId,
      data.tagId,
      ctx.employeeId
    );
    return { ok: true };
  });

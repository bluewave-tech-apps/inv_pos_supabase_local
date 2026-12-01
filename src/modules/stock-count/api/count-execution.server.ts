/**
 * Server Functions for Stock Count Execution & Barcode Scanning
 * Feature: 019-stock-count-management (T033)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server';
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server';
import {
  SubmitCountEntrySchema,
  BulkSubmitCountEntriesSchema,
  BarcodeLookupSchema,
  AssignCountTaskSchema,
} from '../schemas/count-entry.schema';

async function assertSessionBelongsToCompany(sessionId: string, companyId: bigint) {
  const session = await prisma.inventoryCountSession.findFirst({
    where: { id: sessionId, companyId },
    select: { id: true },
  });
  if (!session) {
    throw new Error('FORBIDDEN: Stock count session not found in your company');
  }
}

export const submitCountEntryServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: SubmitCountEntrySchema,
      counterEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionBelongsToCompany(payload.data.sessionId, ctx.companyId);
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.submitEntry(payload.data, ctx.employeeId.toString());
  });

export const bulkSubmitCountEntriesServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: BulkSubmitCountEntriesSchema,
      counterEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionBelongsToCompany(payload.data.sessionId, ctx.companyId);
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.bulkSubmitEntries(payload.data, ctx.employeeId.toString());
  });

export const resolveBarcodeTargetServerFn = createServerFn({ method: 'POST' })
  .validator(BarcodeLookupSchema)
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionBelongsToCompany(payload.sessionId, ctx.companyId);
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.resolveBarcodeTarget(payload);
  });

export const getSessionTasksServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      sessionId: z.string(),
      hasSupervisorPrivileges: z.boolean().default(false),
      locationId: z.string().optional(),
      roundNumber: z.number().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionBelongsToCompany(payload.sessionId, ctx.companyId);
    const supervisorCheck = await authorizeOperation({
      requiredPermission: 'stock_count.approvals',
      employeeId: ctx.employeeId.toString(),
      authUserId: ctx.authUserId,
      throwOnDenied: false,
    });
    const varianceCheck = supervisorCheck.allowed
      ? supervisorCheck
      : await authorizeOperation({
          requiredPermission: 'stock_count.variances',
          employeeId: ctx.employeeId.toString(),
          authUserId: ctx.authUserId,
          throwOnDenied: false,
        });
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.getTasksForSession({
      ...payload,
      hasSupervisorPrivileges: supervisorCheck.allowed || varianceCheck.allowed,
    });
  });

export const assignCountTaskServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: AssignCountTaskSchema,
      assignedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const ctx = await requireAuthenticatedContext();
    await assertSessionBelongsToCompany(payload.data.sessionId, ctx.companyId);
    const { countAssignmentService } = await import('../services/count-assignment.service');
    return await countAssignmentService.assignTask(payload.data, ctx.employeeId.toString());
  });

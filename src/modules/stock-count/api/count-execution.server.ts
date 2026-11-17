/**
 * Server Functions for Stock Count Execution & Barcode Scanning
 * Feature: 019-stock-count-management (T033)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  SubmitCountEntrySchema,
  BulkSubmitCountEntriesSchema,
  BarcodeLookupSchema,
  AssignCountTaskSchema,
} from '../schemas/count-entry.schema';

export const submitCountEntryServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: SubmitCountEntrySchema,
      counterEmployeeId: z.string(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.submitEntry(payload.data, payload.counterEmployeeId);
  });

export const bulkSubmitCountEntriesServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: BulkSubmitCountEntriesSchema,
      counterEmployeeId: z.string(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.bulkSubmitEntries(payload.data, payload.counterEmployeeId);
  });

export const resolveBarcodeTargetServerFn = createServerFn({ method: 'POST' })
  .validator(BarcodeLookupSchema)
  .handler(async ({ data: payload }) => {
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
    const { countExecutionService } = await import('../services/count-execution.service');
    return await countExecutionService.getTasksForSession(payload);
  });

export const assignCountTaskServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      data: AssignCountTaskSchema,
      assignedByEmployeeId: z.string().optional(),
    })
  )
  .handler(async ({ data: payload }) => {
    const { countAssignmentService } = await import('../services/count-assignment.service');
    return await countAssignmentService.assignTask(payload.data, payload.assignedByEmployeeId);
  });

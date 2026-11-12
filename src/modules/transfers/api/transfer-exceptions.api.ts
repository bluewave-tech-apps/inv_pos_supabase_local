/**
 * TanStack Start Server Functions: Transfer Exceptions, Investigations & Reconciliation
 * Feature: 011-inventory-transfers (US9: T065)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  AssignInvestigatorSchema,
  SubmitInvestigationFindingsSchema,
  ResolveExceptionSchema,
  ListExceptionsFilterSchema,
} from '../schemas/transfer-exception.schema';

function serializeBigInt<T>(obj: T): T {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  ) as T;
}

export const assignTransferInvestigatorFn = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => AssignInvestigatorSchema.parse(data))
  .handler(async ({ data }) => {
    const { transferExceptionService } = await import('../services/transfer-exception.service');
    const res = await transferExceptionService.assignInvestigator(data);
    return serializeBigInt(res);
  });

export const submitTransferInvestigationFindingsFn = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => SubmitInvestigationFindingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { transferExceptionService } = await import('../services/transfer-exception.service');
    const res = await transferExceptionService.submitInvestigationFindings(data);
    return serializeBigInt(res);
  });

export const resolveTransferExceptionFn = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => ResolveExceptionSchema.parse(data))
  .handler(async ({ data }) => {
    const { transferReconciliationService } = await import(
      '../services/transfer-reconciliation.service'
    );
    const res = await transferReconciliationService.resolveException(data);
    return serializeBigInt(res);
  });

export const getTransferExceptionByIdFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String),
        exceptionId: z.union([z.string(), z.number()]).transform(String),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const { transferExceptionService } = await import('../services/transfer-exception.service');
    const res = await transferExceptionService.getExceptionById(data.companyId, data.exceptionId);
    return serializeBigInt(res);
  });

export const listTransferExceptionsFn = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => ListExceptionsFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const { transferExceptionService } = await import('../services/transfer-exception.service');
    const res = await transferExceptionService.listExceptions(data);
    return serializeBigInt(res);
  });


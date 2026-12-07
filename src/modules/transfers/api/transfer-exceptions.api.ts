/**
 * TanStack Start Server Functions: Transfer Exceptions, Investigations & Reconciliation
 * Feature: 011-inventory-transfers (US9: T065)
 */

import type { Prisma } from "@/generated/prisma/client";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuthenticatedContext } from "@/modules/auth/services/request-guard.server";
import {
  AssignInvestigatorSchema,
  SubmitInvestigationFindingsSchema,
  ResolveExceptionSchema,
  ListExceptionsFilterSchema,
} from "../schemas/transfer-exception.schema";

/**
 * Maps a Prisma result type to its JSON-serialized shape so TanStack Start's
 * server function type checker recognizes that BigInt, Date, and Decimal
 * instances have been converted to plain strings.
 */
type Serialized<T> = T extends bigint | Date | Prisma.Decimal
  ? string
  : T extends (...args: Array<unknown>) => unknown
    ? never
    : T extends ReadonlyArray<infer U>
      ? Array<Serialized<U>>
      : T extends object
        ? { [K in keyof T]: Serialized<T[K]> }
        : T;

function serializeForTransfer<T>(obj: T): Serialized<T> {
  return JSON.parse(
    JSON.stringify(obj, (_key, value) =>
      typeof value === "bigint" ? value.toString() : value,
    ),
  ) as Serialized<T>;
}

export const assignTransferInvestigatorFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => AssignInvestigatorSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: "transfers.exception.investigate" });
    const { transferExceptionService } =
      await import("../services/transfer-exception.service");
    const res = await transferExceptionService.assignInvestigator({
      ...data,
      companyId: ctx.companyId.toString(),
    });
    return serializeForTransfer(res);
  });

export const submitTransferInvestigationFindingsFn = createServerFn({
  method: "POST",
})
  .validator((data: unknown) => SubmitInvestigationFindingsSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: "transfers.exception.investigate" });
    const { transferExceptionService } =
      await import("../services/transfer-exception.service");
    const res =
      await transferExceptionService.submitInvestigationFindings({
        ...data,
        companyId: ctx.companyId.toString(),
      });
    return serializeForTransfer(res);
  });

export const resolveTransferExceptionFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => ResolveExceptionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: "transfers.exception.resolve" });
    const { transferReconciliationService } =
      await import("../services/transfer-reconciliation.service");
    const res = await transferReconciliationService.resolveException({
      ...data,
      companyId: ctx.companyId.toString(),
      resolvedByEmployeeId: ctx.employeeId.toString(),
    });
    return serializeForTransfer(res);
  });

export const getTransferExceptionByIdFn = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.union([z.string(), z.number()]).transform(String).optional(),
        exceptionId: z.union([z.string(), z.number()]).transform(String),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: "transfers.exception.view" });
    const { transferExceptionService } =
      await import("../services/transfer-exception.service");
    const res = await transferExceptionService.getExceptionById(
      ctx.companyId.toString(),
      data.exceptionId,
    );
    return serializeForTransfer(res);
  });

export const listTransferExceptionsFn = createServerFn({ method: "GET" })
  .validator((data: unknown) => ListExceptionsFilterSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({ requiredPermission: "transfers.exception.view" });
    const { transferExceptionService } =
      await import("../services/transfer-exception.service");
    const res = await transferExceptionService.listExceptions({
      ...data,
      companyId: ctx.companyId.toString(),
    });
    return serializeForTransfer(res);
  });

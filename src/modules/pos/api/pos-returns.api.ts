/**
 * POS Returns, Exchanges & Approvals Server Functions (US5: T044)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { posApprovalService } from '../services/pos-approval.service';
import { posReturnsService } from '../services/pos-returns.service';
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server';
import {
  GrantPosActionApprovalSchema,
  PosApprovalOperationTypeSchema,
  PosApprovalStatusSchema,
  RequestPosApprovalSchema,
  RespondPosApprovalSchema,
} from '../schemas/pos-rbac.schema';
import { CreatePosReturnRequestSchema } from '../schemas/pos.schema';

export const lookupInvoiceForReturnServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z.object({ query: z.string().trim().min(1) }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.return.create',
      requireAssignedToTerminal: false,
    });

    const q = data.query.trim();
    const isNumeric = /^\d+$/.test(q);
    const inv = await prisma.salesInvoice.findFirst({
      where: {
        companyId: ctx.companyId,
        status: 'POSTED',
        ...(isNumeric
          ? { OR: [{ id: BigInt(q) }, { invoiceNumber: { equals: q, mode: 'insensitive' } }] }
          : { invoiceNumber: { contains: q, mode: 'insensitive' } }),
      },
      include: {
        customer: { select: { id: true, name: true } },
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: { select: { name: true, primarySku: true } } },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!inv) {
      throw new Error(`No POSTED invoice matching "${q}" found.`);
    }

    return {
      id: inv.id.toString(),
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate.toISOString(),
      posTerminalId: inv.posTerminalId ?? null,
      warehouseId: inv.warehouseId?.toString() ?? null,
      customerId: inv.customerId?.toString() ?? null,
      customerName: inv.customer?.name ?? 'Walk-In Customer',
      grandTotal: inv.grandTotal.toString(),
      lines: inv.lines.map((l) => {
        const remainingQty = Math.max(0, Number(l.quantity.toString()) - Number(l.returnedQuantity.toString()));
        return {
          salesInvoiceLineId: l.id.toString(),
          inventoryItemId: l.inventoryItemId.toString(),
          itemName: l.inventoryItem.productVariant.product.name,
          sku: l.inventoryItem.productVariant.sku || l.inventoryItem.productVariant.product.primarySku,
          warehouseId: l.warehouseId.toString(),
          unitOfMeasureId: l.unitOfMeasureId.toString(),
          soldQuantity: l.quantity.toString(),
          returnedQuantity: l.returnedQuantity.toString(),
          remainingQuantity: remainingQty.toFixed(4),
          unitPrice: l.unitPrice.toString(),
          lineTotal: l.lineTotal.toString(),
        };
      }),
    };
  });

export const listPosReturnsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
        status: z.string().optional(),
        search: z.string().optional(),
        limit: z.number().int().min(1).max(200).default(50),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.sale.history.view',
      legacyAliasPermission: 'pos.return.create',
      requireAssignedToTerminal: false,
    });
    return await posReturnsService.listPosReturns(ctx.companyId.toString(), data);
  });

export const getPosReturnDetailServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ returnId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.return.create',
      legacyAliasPermission: 'pos.sale.history.view',
      requireAssignedToTerminal: false,
    });
    return await posReturnsService.getReturnDetail(ctx.companyId.toString(), data.returnId);
  });

export const executePosReturnServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    CreatePosReturnRequestSchema.extend({
      submitOnlyForApproval: z.boolean().optional(),
    }).parse(data)
  )
  .handler(async ({ data }) => {
    const { submitOnlyForApproval, ...payload } = data;
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.return.create',
      terminalId: payload.posTerminalId,
      posSessionId: payload.posSessionId,
      registerSessionId: payload.registerSessionId ?? undefined,
      requireActiveTerminal: true,
    });
    return await posReturnsService.executePosReturn(payload, ctx.employeeId, {
      enforceRbac: true,
      authUserId: ctx.userId ?? undefined,
      submitOnlyForApproval,
    });
  });

export const approvePosReturnServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        salesReturnId: z.string().min(1),
        refundMethod: z
          .enum(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_WALLET', 'STORE_CREDIT', 'GIFT_CARD', 'OTHER'])
          .optional(),
        posTerminalId: z.string().optional(),
        posSessionId: z.string().optional(),
        registerSessionId: z.string().optional(),
        approverPin: z.string().regex(/^\d{4,12}$/).optional(),
        decisionNotes: z.string().max(500).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.return.override',
      terminalId: data.posTerminalId,
      requireAssignedToTerminal: false,
    });
    return await posReturnsService.approveAndPostReturn({
      companyId: ctx.companyId,
      salesReturnId: data.salesReturnId,
      approverEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      enforceRbac: true,
      refundMethod: data.refundMethod,
      posTerminalId: data.posTerminalId,
      posSessionId: data.posSessionId,
      registerSessionId: data.registerSessionId,
      approverPin: data.approverPin,
      decisionNotes: data.decisionNotes,
    });
  });

export const listPosApprovalsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        branchId: z.string().optional(),
        status: PosApprovalStatusSchema.optional(),
        operationType: PosApprovalOperationTypeSchema.optional(),
        limit: z.number().int().min(1).max(200).default(100),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.approval.view',
      legacyAliasPermission: 'pos.approval.request',
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    });
    return await posApprovalService.listApprovals({
      companyId: ctx.companyId,
      ...data,
    });
  });

export const requestPosApprovalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RequestPosApprovalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.approval.request',
      terminalId: data.terminalId,
      posSessionId: data.posSessionId ?? undefined,
    });
    return await posApprovalService.requestApproval({
      companyId: ctx.companyId,
      requestedByEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      enforceRbac: true,
      data,
    });
  });

export const grantInlinePinOverrideServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => GrantPosActionApprovalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.terminal.view',
      terminalId: data.terminalId,
    });
    return await posApprovalService.grantInlinePinOverride({
      companyId: ctx.companyId,
      requestedByEmployeeId: ctx.employeeId,
      enforceRbac: true,
      data,
    });
  });

export const decidePosApprovalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => RespondPosApprovalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.approval.decide',
      requireAssignedToTerminal: false,
    });
    return await posApprovalService.decideApproval({
      companyId: ctx.companyId,
      approverEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      enforceRbac: true,
      data,
    });
  });


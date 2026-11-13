import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response';

const ApproveReturnBodySchema = z.object({
  refundMethod: z
    .enum(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_WALLET', 'STORE_CREDIT', 'GIFT_CARD', 'OTHER'])
    .optional(),
  posTerminalId: z.string().optional(),
  posSessionId: z.string().optional(),
  registerSessionId: z.string().optional(),
  approverPin: z.string().regex(/^\d{4,12}$/).optional(),
  decisionNotes: z.string().max(500).optional(),
});

export const Route = createFileRoute('/api/pos/returns/$returnId/approve')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = ApproveReturnBodySchema.parse(await parseJsonBody(request));
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posReturnsService } = await import(
            '@/modules/pos/services/pos-returns.service'
          );

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.return.override',
            terminalId: body.posTerminalId,
            requireAssignedToTerminal: false,
          });

          const posted = await posReturnsService.approveAndPostReturn({
            companyId: ctx.companyId,
            salesReturnId: params.returnId,
            approverEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            enforceRbac: true,
            refundMethod: body.refundMethod,
            posTerminalId: body.posTerminalId,
            posSessionId: body.posSessionId,
            registerSessionId: body.registerSessionId,
            approverPin: body.approverPin,
            decisionNotes: body.decisionNotes,
          });

          return jsonOk({ result: posted });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});


import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response';
import { CreatePosReturnRequestSchema } from '@/modules/pos/schemas/pos.schema';

export const Route = createFileRoute('/api/pos/returns/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posReturnsService } = await import(
            '@/modules/pos/services/pos-returns.service'
          );

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.sale.history.view',
            legacyAliasPermission: 'pos.return.create',
            requireAssignedToTerminal: false,
          });

          const items = await posReturnsService.listPosReturns(ctx.companyId.toString(), {
            branchId: url.searchParams.get('branchId') ?? undefined,
            status: url.searchParams.get('status') ?? undefined,
            search: url.searchParams.get('search') ?? undefined,
            limit: Number(url.searchParams.get('limit') ?? '50'),
          });

          return jsonOk({ returns: items });
        } catch (err) {
          return jsonError(err);
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request);
          const parsed = CreatePosReturnRequestSchema.parse(body);
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posReturnsService } = await import(
            '@/modules/pos/services/pos-returns.service'
          );

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'refunds.request.create_pos',
            legacyAliasPermission: 'pos.return.create',
            terminalId: parsed.posTerminalId,
            posSessionId: parsed.posSessionId,
            registerSessionId: parsed.registerSessionId ?? undefined,
            requireActiveTerminal: true,
          });

          const result = await posReturnsService.executePosReturn(parsed, ctx.employeeId, {
            enforceRbac: true,
            authUserId: ctx.userId ?? undefined,
            submitOnlyForApproval: Boolean(body.submitOnlyForApproval),
          });

          return jsonOk(
            {
              result,
              refund: (result as { refundRequest?: unknown }).refundRequest ?? null,
            },
            result.isIdempotentReplay ? 200 : 201
          );
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});


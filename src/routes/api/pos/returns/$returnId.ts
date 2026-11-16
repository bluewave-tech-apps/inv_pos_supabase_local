import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response';

export const Route = createFileRoute('/api/pos/returns/$returnId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posReturnsService } = await import(
            '@/modules/pos/services/pos-returns.service'
          );
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'refunds.request.view',
            legacyAliasPermission: 'pos.return.create',
            requireAssignedToTerminal: false,
          });

          const detail = await posReturnsService.getReturnDetail(
            ctx.companyId.toString(),
            params.returnId
          );
          return jsonOk({
            return: detail,
            refund: (detail as { refundRequest?: unknown }).refundRequest ?? null,
          });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});


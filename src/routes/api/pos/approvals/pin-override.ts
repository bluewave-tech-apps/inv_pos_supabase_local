import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response';

export const Route = createFileRoute('/api/pos/approvals/pin-override')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request);
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posApprovalService } = await import(
            '@/modules/pos/services/pos-approval.service'
          );
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.view',
            terminalId: typeof body.terminalId === 'string' ? body.terminalId : undefined,
          });

          const approval = await posApprovalService.grantInlinePinOverride({
            companyId: ctx.companyId,
            requestedByEmployeeId: ctx.employeeId,
            enforceRbac: true,
            data: body,
          });
          return jsonOk({ approval }, 201);
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});


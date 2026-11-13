import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response';

export const Route = createFileRoute('/api/pos/approvals/$approvalId/decide')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posApprovalService } = await import(
            '@/modules/pos/services/pos-approval.service'
          );
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.approval.decide',
            requireAssignedToTerminal: false,
          });

          const approval = await posApprovalService.decideApproval({
            companyId: ctx.companyId,
            approverEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            enforceRbac: true,
            data: {
              ...body,
              approvalId: params.approvalId,
            },
          });
          return jsonOk({ approval });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});


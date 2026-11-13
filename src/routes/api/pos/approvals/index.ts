import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response';
import type { PosApprovalOperationType, PosApprovalStatus } from '@/modules/pos/types/pos.types';

export const Route = createFileRoute('/api/pos/approvals/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          );
          const { posApprovalService } = await import(
            '@/modules/pos/services/pos-approval.service'
          );
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.approval.view',
            legacyAliasPermission: 'pos.approval.request',
            terminalId: url.searchParams.get('terminalId') ?? undefined,
            requireAssignedToTerminal: false,
          });

          const approvals = await posApprovalService.listApprovals({
            companyId: ctx.companyId,
            terminalId: url.searchParams.get('terminalId') ?? undefined,
            branchId: url.searchParams.get('branchId') ?? undefined,
            status: (url.searchParams.get('status') as PosApprovalStatus) ?? undefined,
            operationType:
              (url.searchParams.get('operationType') as PosApprovalOperationType) ?? undefined,
            limit: Number(url.searchParams.get('limit') ?? '100'),
          });
          return jsonOk({ approvals });
        } catch (err) {
          return jsonError(err);
        }
      },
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
            requiredPermission: 'pos.approval.request',
            terminalId: typeof body.terminalId === 'string' ? body.terminalId : undefined,
          });

          const approval = await posApprovalService.requestApproval({
            companyId: ctx.companyId,
            requestedByEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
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


import { createFileRoute } from '@tanstack/react-router';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/approve')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<{ reason?: string | null }>(request);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.approve');
          const customer = await customerService.decideCustomerApproval(
            ctx.companyId,
            params.customerId,
            { decision: 'APPROVE', reason: body.reason ?? null },
            ctx.employeeId
          );
          return jsonOk({ customer });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

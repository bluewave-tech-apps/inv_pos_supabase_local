import { createFileRoute } from '@tanstack/react-router';
import { ChangeCustomerStatusInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

const STATUS_PERM_MAP: Record<string, string> = {
  ACTIVATE: 'customers.activate',
  DEACTIVATE: 'customers.deactivate',
  BLOCK: 'customers.block',
  UNBLOCK: 'customers.unblock',
  ARCHIVE: 'customers.archive',
};

export const Route = createFileRoute('/api/customers/$customerId/status')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = ChangeCustomerStatusInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const requiredPerm = STATUS_PERM_MAP[input.action] ?? 'customers.update';
          const ctx = await requireAuthorizedCustomerContext(requiredPerm);
          const customer = await customerService.changeCustomerStatus(
            ctx.companyId,
            params.customerId,
            input,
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

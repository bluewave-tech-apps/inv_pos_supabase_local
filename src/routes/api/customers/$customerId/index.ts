import { createFileRoute } from '@tanstack/react-router';
import { UpdateCustomerInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.view');
          const customer = await customerService.getCustomerById(
            ctx.companyId,
            params.customerId
          );
          return jsonOk({ customer });
        } catch (err) {
          return jsonError(err);
        }
      },
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = UpdateCustomerInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.update');
          const customer = await customerService.updateCustomer(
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

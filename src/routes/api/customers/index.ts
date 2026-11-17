import { createFileRoute } from '@tanstack/react-router';
import {
  CreateCustomerInputSchema,
  CustomerListQuerySchema,
} from '@/modules/customers/schemas/customer.schema';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const query = CustomerListQuerySchema.parse(
            Object.fromEntries(url.searchParams.entries())
          );
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.view');
          const result = await customerService.listCustomers(ctx.companyId, query);
          return jsonOk(result);
        } catch (err) {
          return jsonError(err);
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CreateCustomerInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.create');
          const customer = await customerService.createCustomer(
            ctx.companyId,
            input,
            ctx.employeeId
          );
          return jsonCreated({ customer });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

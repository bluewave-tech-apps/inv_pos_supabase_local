import { createFileRoute } from '@tanstack/react-router';
import { PosCustomerSearchQuerySchema } from '@/modules/customers/schemas/customer.schema';
import { jsonError, jsonOk } from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/search')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const query = PosCustomerSearchQuerySchema.parse(
            Object.fromEntries(url.searchParams.entries())
          );
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerService } = await import(
            '@/modules/customers/services/customer.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.pos.select');
          const customers = await customerService.searchCustomersForPos(ctx.companyId, query);
          return jsonOk({ items: customers });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

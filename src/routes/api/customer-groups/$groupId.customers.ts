import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk } from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customer-groups/$groupId/customers')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const url = new URL(request.url);
          const page = Number(url.searchParams.get('page') ?? '1');
          const pageSize = Number(url.searchParams.get('pageSize') ?? '25');
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerGroupService } = await import(
            '@/modules/customers/services/customer-group.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
          const result = await customerGroupService.listGroupCustomers(
            ctx.companyId,
            params.groupId,
            page,
            pageSize
          );
          return jsonOk(result);
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

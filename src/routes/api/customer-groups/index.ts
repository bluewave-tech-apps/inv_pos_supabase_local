import { createFileRoute } from '@tanstack/react-router';
import { CustomerGroupInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customer-groups/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const onlyActive = url.searchParams.get('onlyActive') === 'true';
          const search = url.searchParams.get('search') ?? undefined;
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerGroupService } = await import(
            '@/modules/customers/services/customer-group.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
          const items = await customerGroupService.listGroups(ctx.companyId, {
            onlyActive,
            search,
          });
          return jsonOk({ items });
        } catch (err) {
          return jsonError(err);
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerGroupInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerGroupService } = await import(
            '@/modules/customers/services/customer-group.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.groups.manage');
          const group = await customerGroupService.createGroup(
            ctx.companyId,
            input,
            ctx.employeeId
          );
          return jsonCreated({ group });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

import { createFileRoute } from '@tanstack/react-router';
import { CustomerGroupInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customer-groups/$groupId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerGroupService } = await import(
            '@/modules/customers/services/customer-group.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.groups.view');
          const group = await customerGroupService.getGroupById(
            ctx.companyId,
            params.groupId
          );
          return jsonOk({ group });
        } catch (err) {
          return jsonError(err);
        }
      },
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerGroupInputSchema.partial().parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerGroupService } = await import(
            '@/modules/customers/services/customer-group.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.groups.manage');
          const group = await customerGroupService.updateGroup(
            ctx.companyId,
            params.groupId,
            input,
            ctx.employeeId
          );
          return jsonOk({ group });
        } catch (err) {
          return jsonError(err);
        }
      },
      DELETE: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerGroupService } = await import(
            '@/modules/customers/services/customer-group.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.groups.manage');
          await customerGroupService.deleteGroup(
            ctx.companyId,
            params.groupId,
            ctx.employeeId
          );
          return jsonOk({ ok: true });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

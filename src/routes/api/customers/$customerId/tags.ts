import { createFileRoute } from '@tanstack/react-router';
import { AssignCustomerTagsSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/tags')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = AssignCustomerTagsSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerTagService } = await import(
            '@/modules/customers/services/customer-tag.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
          const tags = await customerTagService.assignTagsToCustomer(
            ctx.companyId,
            params.customerId,
            input,
            ctx.employeeId
          );
          return jsonOk({ tags });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

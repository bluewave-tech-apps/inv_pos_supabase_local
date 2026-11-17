import { createFileRoute } from '@tanstack/react-router';
import { CustomerTagInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customer-tags/$tagId')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerTagInputSchema.partial().parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerTagService } = await import(
            '@/modules/customers/services/customer-tag.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
          const tag = await customerTagService.updateTag(
            ctx.companyId,
            params.tagId,
            input,
            ctx.employeeId
          );
          return jsonOk({ tag });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

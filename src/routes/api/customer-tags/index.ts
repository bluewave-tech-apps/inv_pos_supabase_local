import { createFileRoute } from '@tanstack/react-router';
import { CustomerTagInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customer-tags/')({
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
          const { customerTagService } = await import(
            '@/modules/customers/services/customer-tag.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.tags.view');
          const items = await customerTagService.listTags(ctx.companyId, {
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
          const input = CustomerTagInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerTagService } = await import(
            '@/modules/customers/services/customer-tag.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.tags.manage');
          const tag = await customerTagService.createTag(
            ctx.companyId,
            input,
            ctx.employeeId
          );
          return jsonCreated({ tag });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

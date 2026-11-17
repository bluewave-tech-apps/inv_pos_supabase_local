import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk } from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/history')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const url = new URL(request.url);
          const limit = Number(url.searchParams.get('limit') ?? '100');
          const category = (url.searchParams.get('category') as any) ?? undefined;
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerHistoryService } = await import(
            '@/modules/customers/services/customer-history.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.history.view');
          const items = await customerHistoryService.getCustomerTimeline(
            ctx.companyId,
            params.customerId,
            { limit, category }
          );
          return jsonOk({ items });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

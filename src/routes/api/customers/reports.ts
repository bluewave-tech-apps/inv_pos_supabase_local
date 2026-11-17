import { createFileRoute } from '@tanstack/react-router';
import { jsonError, jsonOk } from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/reports')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerReportsService } = await import(
            '@/modules/customers/services/customer-reports.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.reports.view');
          const summary = await customerReportsService.getSummaryReport(ctx.companyId);
          return jsonOk({ summary });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

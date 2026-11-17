import { createFileRoute } from '@tanstack/react-router';
import { CustomerListQuerySchema } from '@/modules/customers/schemas/customer.schema';
import { jsonError } from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/export')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const query = CustomerListQuerySchema.partial().parse(
            Object.fromEntries(url.searchParams.entries())
          );
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerImportExportService } = await import(
            '@/modules/customers/services/customer-import-export.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.export');
          const result = await customerImportExportService.exportCustomersCsv(
            ctx.companyId,
            query
          );
          return new Response(result.csv, {
            status: 200,
            headers: {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="${result.filename}"`,
            },
          });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

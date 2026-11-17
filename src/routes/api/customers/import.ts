import { createFileRoute } from '@tanstack/react-router';
import { ImportCustomersInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/import')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request);
          const input = ImportCustomersInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerImportExportService } = await import(
            '@/modules/customers/services/customer-import-export.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.import');
          const result = await customerImportExportService.importCustomersCsv(
            ctx.companyId,
            input,
            ctx.employeeId
          );
          return jsonOk(result);
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

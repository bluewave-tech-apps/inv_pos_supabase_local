import { createFileRoute } from '@tanstack/react-router';
import { MergeCustomersInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/merge')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<Record<string, unknown>>(request);
          const input = MergeCustomersInputSchema.parse({
            ...body,
            sourceCustomerId: body.sourceCustomerId ?? params.customerId,
          });
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerMergeService } = await import(
            '@/modules/customers/services/customer-merge.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.merge');
          const result = await customerMergeService.mergeCustomers(
            ctx.companyId,
            input,
            ctx.employeeId
          );
          return jsonOk({ merge: result });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

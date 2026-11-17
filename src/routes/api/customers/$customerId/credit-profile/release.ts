import { createFileRoute } from '@tanstack/react-router';
import { CreditReleaseInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/credit-profile/release')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CreditReleaseInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerCreditService } = await import(
            '@/modules/customers/services/customer-credit.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.credit.release');
          const exposure = await customerCreditService.releaseCreditHold(
            ctx.companyId,
            params.customerId,
            input,
            ctx.employeeId
          );
          return jsonOk({ exposure });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

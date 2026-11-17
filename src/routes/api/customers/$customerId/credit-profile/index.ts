import { createFileRoute } from '@tanstack/react-router';
import { UpdateCreditProfileInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/credit-profile/')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerCreditService } = await import(
            '@/modules/customers/services/customer-credit.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.credit.view');
          const [exposure, history] = await Promise.all([
            customerCreditService.getCreditExposure(ctx.companyId, params.customerId),
            customerCreditService.listCreditLimitHistory(ctx.companyId, params.customerId),
          ]);
          return jsonOk({ exposure, history });
        } catch (err) {
          return jsonError(err);
        }
      },
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = UpdateCreditProfileInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerCreditService } = await import(
            '@/modules/customers/services/customer-credit.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.credit.update');
          const exposure = await customerCreditService.updateCreditProfile(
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

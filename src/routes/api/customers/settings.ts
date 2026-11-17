import { createFileRoute } from '@tanstack/react-router';
import { CustomerSettingsInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/settings')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerSettingsService } = await import(
            '@/modules/customers/services/customer-settings.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.settings.view');
          const settings = await customerSettingsService.getSettings(ctx.companyId);
          return jsonOk({ settings });
        } catch (err) {
          return jsonError(err);
        }
      },
      PATCH: async ({ request }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerSettingsInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerSettingsService } = await import(
            '@/modules/customers/services/customer-settings.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.settings.manage');
          const settings = await customerSettingsService.updateSettings(
            ctx.companyId,
            ctx.employeeId,
            input
          );
          return jsonOk({ settings });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

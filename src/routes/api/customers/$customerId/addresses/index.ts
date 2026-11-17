import { createFileRoute } from '@tanstack/react-router';
import { CustomerAddressInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/addresses/')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerAddressService } = await import(
            '@/modules/customers/services/customer-address.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.addresses.view');
          const items = await customerAddressService.listAddresses(
            ctx.companyId,
            params.customerId
          );
          return jsonOk({ items });
        } catch (err) {
          return jsonError(err);
        }
      },
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerAddressInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerAddressService } = await import(
            '@/modules/customers/services/customer-address.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
          const address = await customerAddressService.addAddress(
            ctx.companyId,
            params.customerId,
            input,
            ctx.employeeId
          );
          return jsonCreated({ address });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

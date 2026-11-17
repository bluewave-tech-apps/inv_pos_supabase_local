import { createFileRoute } from '@tanstack/react-router';
import { SetDefaultAddressInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/addresses/$addressId/set-default')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = SetDefaultAddressInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerAddressService } = await import(
            '@/modules/customers/services/customer-address.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
          const address = await customerAddressService.setDefaultAddress(
            ctx.companyId,
            params.customerId,
            params.addressId,
            input,
            ctx.employeeId
          );
          return jsonOk({ address });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

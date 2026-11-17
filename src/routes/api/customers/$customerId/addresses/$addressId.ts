import { createFileRoute } from '@tanstack/react-router';
import { CustomerAddressInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/addresses/$addressId')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerAddressInputSchema.partial().parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerAddressService } = await import(
            '@/modules/customers/services/customer-address.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
          const address = await customerAddressService.updateAddress(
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
      DELETE: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerAddressService } = await import(
            '@/modules/customers/services/customer-address.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.addresses.manage');
          await customerAddressService.archiveAddress(
            ctx.companyId,
            params.customerId,
            params.addressId,
            ctx.employeeId
          );
          return jsonOk({ ok: true });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

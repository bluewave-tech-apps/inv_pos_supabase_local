import { createFileRoute } from '@tanstack/react-router';
import { CustomerContactInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/contacts/$contactId')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request);
          const input = CustomerContactInputSchema.partial().parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerContactService } = await import(
            '@/modules/customers/services/customer-contact.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.contacts.manage');
          const contact = await customerContactService.updateContact(
            ctx.companyId,
            params.customerId,
            params.contactId,
            input,
            ctx.employeeId
          );
          return jsonOk({ contact });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

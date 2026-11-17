import { createFileRoute } from '@tanstack/react-router';
import { CustomerContactInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/contacts/')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerContactService } = await import(
            '@/modules/customers/services/customer-contact.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.contacts.view');
          const items = await customerContactService.listContacts(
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
          const input = CustomerContactInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerContactService } = await import(
            '@/modules/customers/services/customer-contact.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.contacts.manage');
          const contact = await customerContactService.addContact(
            ctx.companyId,
            params.customerId,
            input,
            ctx.employeeId
          );
          return jsonCreated({ contact });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

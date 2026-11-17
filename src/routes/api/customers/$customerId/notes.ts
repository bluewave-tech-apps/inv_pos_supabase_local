import { createFileRoute } from '@tanstack/react-router';
import { CustomerNoteInputSchema } from '@/modules/customers/schemas/customer.schema';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/notes')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerNotesDocsService } = await import(
            '@/modules/customers/services/customer-notes-docs.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.notes.view');
          const items = await customerNotesDocsService.listNotes(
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
          const input = CustomerNoteInputSchema.parse(body);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerNotesDocsService } = await import(
            '@/modules/customers/services/customer-notes-docs.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.notes.manage');
          const note = await customerNotesDocsService.addNote(
            ctx.companyId,
            params.customerId,
            input,
            ctx.employeeId
          );
          return jsonCreated({ note });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

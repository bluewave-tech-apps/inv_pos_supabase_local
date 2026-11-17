import { createFileRoute } from '@tanstack/react-router';
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/customers/utils/customer-api-response';

export const Route = createFileRoute('/api/customers/$customerId/documents')({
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
          const ctx = await requireAuthorizedCustomerContext('customers.documents.view');
          const items = await customerNotesDocsService.listDocuments(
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
          const body = await parseJsonBody<Record<string, unknown>>(request);
          const { requireAuthorizedCustomerContext } = await import(
            '@/modules/customers/utils/customer-request-guard.server'
          );
          const { customerNotesDocsService } = await import(
            '@/modules/customers/services/customer-notes-docs.service'
          );
          const ctx = await requireAuthorizedCustomerContext('customers.documents.manage');
          const document = await customerNotesDocsService.attachDocument(
            ctx.companyId,
            params.customerId,
            body as any,
            ctx.employeeId
          );
          return jsonCreated({ document });
        } catch (err) {
          return jsonError(err);
        }
      },
    },
  },
});

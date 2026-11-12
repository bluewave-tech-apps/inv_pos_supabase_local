/**
 * Route: /inventory/transfers/exceptions/
 * Feature: 011-inventory-transfers (US9: T067)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferInvestigationWorkspace } from '@/modules/transfers/components/TransferInvestigationWorkspace';

function TransferExceptionsListPage() {
  return (
    <div className="mx-auto max-w-7xl p-6">
      <TransferInvestigationWorkspace
        companyId="1"
        actorEmployeeId="1"
      />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/exceptions/')({
  component: TransferExceptionsListPage,
});


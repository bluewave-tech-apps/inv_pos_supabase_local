/**
 * Route: /inventory/transfers/dispatch/$transferId
 * Feature: 011-inventory-transfers (US4: T040)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferDispatchWorkspace } from '@/modules/transfers/components/TransferDispatchWorkspace';

function TransferDispatchPage() {
  const { transferId } = Route.useParams();
  return (
    <div className="mx-auto max-w-7xl p-6">
      <TransferDispatchWorkspace
        companyId="1"
        transferId={transferId}
        actorEmployeeId="1"
      />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/dispatch/$transferId')({
  component: TransferDispatchPage,
});


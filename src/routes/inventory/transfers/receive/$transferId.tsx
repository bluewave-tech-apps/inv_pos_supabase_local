/**
 * Route: /inventory/transfers/receive/$transferId
 * Feature: 011-inventory-transfers (US5: T047)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferReceivingWorkspace } from '@/modules/transfers/components/TransferReceivingWorkspace';

function TransferReceivingPage() {
  const { transferId } = Route.useParams();
  return (
    <div className="mx-auto max-w-7xl p-6">
      <TransferReceivingWorkspace
        companyId="1"
        transferId={transferId}
        actorEmployeeId="1"
      />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/receive/$transferId')({
  component: TransferReceivingPage,
});


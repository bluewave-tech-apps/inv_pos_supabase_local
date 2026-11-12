/**
 * Route: /inventory/transfers/$transferId
 * Feature: 011-inventory-transfers (US6: T052)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferDetailView } from '@/modules/transfers/components/TransferDetailView';

function TransferDetailPage() {
  const { transferId } = Route.useParams();
  return (
    <div className="mx-auto max-w-7xl p-6">
      <TransferDetailView
        companyId="1"
        transferId={transferId}
        actorEmployeeId="1"
      />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/$transferId')({
  component: TransferDetailPage,
});


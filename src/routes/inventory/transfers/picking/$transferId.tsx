/**
 * Route: /inventory/transfers/picking/$transferId (Warehouse Picking Workspace)
 * Feature: 011-inventory-transfers (US3: T033)
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { TransferPickingWorkspace } from '@/modules/transfers/components/TransferPickingWorkspace';

function TransferPickingRoutePage() {
  const { transferId } = Route.useParams();
  return (
    <div className="container mx-auto max-w-5xl p-6">
      <TransferPickingWorkspace
        companyId="1"
        transferId={transferId}
        transferNumber={`TRF-${transferId}`}
        actorEmployeeId="1"
      />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/picking/$transferId')({
  component: TransferPickingRoutePage,
});


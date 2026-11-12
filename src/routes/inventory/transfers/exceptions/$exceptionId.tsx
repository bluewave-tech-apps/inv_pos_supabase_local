/**
 * Funded Discrepancy & Shortage Investigation Detail Route: /inventory/transfers/exceptions/$exceptionId
 * Feature: 011-inventory-transfers (US9: T067)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferInvestigationWorkspace } from '@/modules/transfers/components/TransferInvestigationWorkspace';

function TransferExceptionDetailPage() {
  const { exceptionId } = Route.useParams();
  return (
    <div className="mx-auto max-w-7xl p-6">
      <TransferInvestigationWorkspace
        companyId="1"
        exceptionId={exceptionId}
        actorEmployeeId="1"
      />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/exceptions/$exceptionId')({
  component: TransferExceptionDetailPage,
});


/**
 * Route: /inventory/transfers/reports/
 * Feature: 011-inventory-transfers (US10: T074)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferReportsView } from '@/modules/transfers/components/TransferReportsView';

function TransferReportsPage() {
  return (
    <div className="mx-auto max-w-7xl p-6">
      <TransferReportsView companyId="1" canViewCost={true} />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/reports/')({
  component: TransferReportsPage,
});


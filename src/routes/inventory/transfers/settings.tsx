/**
 * Route: /inventory/transfers/settings
 * Feature: 011-inventory-transfers (US11: T079)
 */

import { createFileRoute } from '@tanstack/react-router';
import { TransferSettingsView } from '@/modules/transfers/components/TransferSettingsView';

function TransferSettingsPage() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <TransferSettingsView companyId="1" actorEmployeeId="1" />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/settings')({
  component: TransferSettingsPage,
});


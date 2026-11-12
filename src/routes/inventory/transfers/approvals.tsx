/**
 * Route: /inventory/transfers/approvals (Transfer Approval Queue)
 * Feature: 011-inventory-transfers (US1: T020)
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { TransferApprovalQueue } from '@/modules/transfers/components/TransferApprovalQueue';

function TransferApprovalsPage() {
  return (
    <div className="container mx-auto max-w-6xl p-6">
      <TransferApprovalQueue companyId="1" approverEmployeeId="1" items={[]} />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/approvals')({
  component: TransferApprovalsPage,
});


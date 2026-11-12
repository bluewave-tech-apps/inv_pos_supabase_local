/**
 * Route: /inventory/transfers (Transfer Dashboard & List)
 * Feature: 011-inventory-transfers (US1: T020)
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { TransferDashboard } from '@/modules/transfers/components/TransferDashboard';

function TransfersIndexPage() {
  return (
    <div className="container mx-auto max-w-7xl p-6">
      <TransferDashboard transfers={[]} />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/')({
  component: TransfersIndexPage,
});


/**
 * Route: /inventory/transfers/new (Create Transfer Request)
 * Feature: 011-inventory-transfers (US1: T020)
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { TransferCreateForm } from '@/modules/transfers/components/TransferCreateForm';

function NewTransferRequestPage() {
  return (
    <div className="container mx-auto max-w-5xl p-6">
      <TransferCreateForm companyId="1" warehouses={[]} />
    </div>
  );
}

export const Route = createFileRoute('/inventory/transfers/new')({
  component: NewTransferRequestPage,
});


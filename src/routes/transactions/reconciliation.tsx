/**
 * Transaction Financial & Inventory Reconciliation Route
 * Feature: 010-transactions-management (US11: T078)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  runInventoryLedgerReconciliationServerFn,
  runFinancialPaymentReconciliationServerFn,
} from '@/modules/transactions/api/reconciliation.api';
import { ReconciliationDashboard } from '@/modules/transactions/components/ReconciliationDashboard';

export const Route = createFileRoute('/transactions/reconciliation')({
  component: ReconciliationPage,
});

function ReconciliationPage() {
  const [inventoryReport, setInventoryReport] = useState<any | null>(null);
  const [financialReport, setFinancialReport] = useState<any | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const handleRunInventory = async () => {
    setIsRunning(true);
    try {
      const res = await runInventoryLedgerReconciliationServerFn({
        data: { companyId: '1', warehouseId: '1' },
      });
      setInventoryReport(res);
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunFinancial = async () => {
    setIsRunning(true);
    try {
      const res = await runFinancialPaymentReconciliationServerFn({
        data: { companyId: '1' },
      });
      setFinancialReport(res);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-6 w-6 text-indigo-600" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Automated Inventory & Financial Reconciliation
          </h1>
          <p className="text-sm text-slate-500">
            Detect mathematical drift between physical stock balances, immutable ledger entries, and payment settlements
          </p>
        </div>
      </div>

      <ReconciliationDashboard
        inventoryReport={inventoryReport}
        financialReport={financialReport}
        onRunInventoryReconciliation={handleRunInventory}
        onRunFinancialReconciliation={handleRunFinancial}
        isRunning={isRunning}
      />
    </div>
  );
}


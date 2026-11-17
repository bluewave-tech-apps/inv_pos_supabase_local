/**
 * Transaction Financial & Inventory Reconciliation Route
 * Feature: 010-transactions-management (US11: T078)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import {
  listReconciliationWarehousesServerFn,
  runInventoryLedgerReconciliationServerFn,
  runFinancialPaymentReconciliationServerFn,
} from '@/modules/transactions/api/reconciliation.api';
import { ReconciliationDashboard } from '@/modules/transactions/components/ReconciliationDashboard';

export const Route = createFileRoute('/transactions/reconciliation')({
  component: ReconciliationRoute,
});

function ReconciliationRoute() {
  return (
    <ScreenGuard screenKey="transactions.reconciliation">
      <ReconciliationPage />
    </ScreenGuard>
  );
}

function ReconciliationPage() {
  const { t } = useTranslation();
  const [warehouses, setWarehouses] = useState<
    Array<{ id: string; name: string; warehouseCode: string; branchName?: string }>
  >([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [inventoryReport, setInventoryReport] = useState<any | null>(null);
  const [financialReport, setFinancialReport] = useState<any | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    listReconciliationWarehousesServerFn()
      .then((list) => {
        setWarehouses(list);
        if (list.length > 0) {
          setSelectedWarehouseId((prev) => prev || list[0].id);
        }
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load warehouses');
      });
  }, []);

  const handleRunInventory = async () => {
    if (!selectedWarehouseId) return;
    setIsRunning(true);
    try {
      const res = await runInventoryLedgerReconciliationServerFn({
        data: { warehouseId: selectedWarehouseId },
      });
      setInventoryReport(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stock audit failed');
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunFinancial = async () => {
    setIsRunning(true);
    try {
      const res = await runFinancialPaymentReconciliationServerFn({
        data: {},
      });
      setFinancialReport(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Financial audit failed');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-6 w-6 text-indigo-600 dark:text-amber-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {t('transactions.reconTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('transactions.reconSubtitle')}
          </p>
        </div>
      </div>

      <ReconciliationDashboard
        warehouses={warehouses}
        selectedWarehouseId={selectedWarehouseId}
        onWarehouseChange={setSelectedWarehouseId}
        inventoryReport={inventoryReport}
        financialReport={financialReport}
        onRunInventoryReconciliation={handleRunInventory}
        onRunFinancialReconciliation={handleRunFinancial}
        isRunning={isRunning}
      />
    </div>
  );
}


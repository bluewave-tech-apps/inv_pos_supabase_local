/**
 * Customer & Supplier Aging Balances Route
 * Feature: 010-transactions-management (US8: T061)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { Scale, RefreshCw } from 'lucide-react';
import { listCustomerAgingBalancesServerFn } from '@/modules/payments/api/payments.api';
import {
  CustomerBalanceTable,
  type CustomerAgingRow,
} from '@/modules/payments/components/CustomerBalanceTable';

export const Route = createFileRoute('/payments/balances')({
  component: CustomerBalancesPage,
});

function CustomerBalancesPage() {
  const [rows, setRows] = useState<CustomerAgingRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadBalances = async () => {
    setLoading(true);
    try {
      const res = await listCustomerAgingBalancesServerFn({ data: { companyId: '1' } });
      setRows(res);
    } catch (err) {
      console.error('Failed to load aging balances', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBalances();
  }, []);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Scale className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Customer Aging & Balance Reconciliation
            </h1>
            <p className="text-sm text-muted-foreground">
              Real-time 0–30, 31–60, 61–90, and &gt;90 day receivable buckets vs. ledger balances
            </p>
          </div>
        </div>
        <button
          onClick={loadBalances}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <CustomerBalanceTable rows={rows} loading={loading} />
    </div>
  );
}


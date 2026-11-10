/**
 * Unified Enterprise Transactions Dashboard Route
 * Feature: 010-transactions-management (US10: T073)
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { queryUnifiedTransactionsServerFn } from '@/modules/transactions/api/transactions.api';
import { TransactionFilters } from '@/modules/transactions/components/TransactionFilters';
import { TransactionTable } from '@/modules/transactions/components/TransactionTable';
import type { UnifiedTransactionItem } from '@/modules/transactions/services/transactions-query.service';

export const Route = createFileRoute('/transactions/')({
  component: UnifiedTransactionsDashboardPage,
});

function UnifiedTransactionsDashboardPage() {
  const [items, setItems] = useState<UnifiedTransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');

  const loadFeed = async () => {
    setLoading(true);
    try {
      const res = await queryUnifiedTransactionsServerFn({
        data: {
          companyId: '1',
          category: (category as any) || undefined,
          status: status || undefined,
          search: search || undefined,
          limit: 100,
        },
      });
      setItems(res);
    } catch (err) {
      console.error('Failed to query unified transactions', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, [category, status, search]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Activity className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Enterprise Transactions Hub
            </h1>
            <p className="text-sm text-slate-500">
              Unified cross-module ledger across POS, B2B Sales, Returns, Purchasing, Payments & Transfers
            </p>
          </div>
        </div>
        <Link
          to="/transactions/reconciliation"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <ShieldCheck className="h-4 w-4" /> Financial & Stock Reconciliation
        </Link>
      </div>

      <TransactionFilters
        search={search}
        onSearchChange={setSearch}
        category={category}
        onCategoryChange={setCategory}
        status={status}
        onStatusChange={setStatus}
      />

      <TransactionTable items={items} loading={loading} />
    </div>
  );
}


/**
 * Unified Enterprise Transactions Dashboard Route
 * Feature: 010-transactions-management (US10: T073)
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { queryUnifiedTransactionsServerFn } from '@/modules/transactions/api/transactions.api';
import { TransactionFilters } from '@/modules/transactions/components/TransactionFilters';
import { TransactionTable } from '@/modules/transactions/components/TransactionTable';
import type { UnifiedTransactionItem } from '@/modules/transactions/services/transactions-query.service';

export const Route = createFileRoute('/transactions/')({
  component: UnifiedTransactionsRoute,
});

function UnifiedTransactionsRoute() {
  return (
    <ScreenGuard screenKey="transactions.dashboard">
      <UnifiedTransactionsDashboardPage />
    </ScreenGuard>
  );
}

function UnifiedTransactionsDashboardPage() {
  const { t } = useTranslation();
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
          category: (category as any) || undefined,
          status: status || undefined,
          search: search || undefined,
          limit: 100,
        },
      });
      setItems(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, [category, status, search]);

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Activity className="h-6 w-6 text-indigo-600 dark:text-amber-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {t('transactions.hubTitle')}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('transactions.hubSubtitle')}
            </p>
          </div>
        </div>
        <PermissionGate permission="transactions.reconciliation.view">
          <Link
            to="/transactions/reconciliation"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 dark:bg-amber-500 px-4 py-2 text-sm font-semibold text-white dark:text-slate-950 hover:bg-indigo-700 dark:hover:bg-amber-400 transition-colors"
          >
            <ShieldCheck className="h-4 w-4" /> {t('transactions.reconciliationAction')}
          </Link>
        </PermissionGate>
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


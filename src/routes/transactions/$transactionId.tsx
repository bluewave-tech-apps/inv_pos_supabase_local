/**
 * Transaction Detail, Document Lineage & Authorized Reversal Route
 * Feature: 010-transactions-management (US10: T073)
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  getSalesInvoiceLineageTreeServerFn,
  reverseSalesInvoiceServerFn,
} from '@/modules/transactions/api/transactions.api';
import { DocumentLineageTree } from '@/modules/transactions/components/DocumentLineageTree';
import type { DocumentLineageNode } from '@/modules/transactions/types/transactions.types';

export const Route = createFileRoute('/transactions/$transactionId')({
  component: TransactionDetailRoute,
});

function TransactionDetailRoute() {
  return (
    <ScreenGuard screenKey="transactions.detail">
      <TransactionDetailPage />
    </ScreenGuard>
  );
}

function TransactionDetailPage() {
  const { t } = useTranslation();
  const { transactionId } = Route.useParams();
  const [lineage, setLineage] = useState<DocumentLineageNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  const loadLineage = async () => {
    setLoading(true);
    try {
      const tree = await getSalesInvoiceLineageTreeServerFn({
        data: { salesInvoiceId: transactionId },
      });
      setLineage(tree);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load lineage tree');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLineage();
  }, [transactionId]);

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalReason || reversalReason.trim().length < 5) return;
    setIsReversing(true);
    try {
      await reverseSalesInvoiceServerFn({
        data: {
          salesInvoiceId: transactionId,
          reversalReason,
          idempotencyKey: `UI-REV-${transactionId}-${Date.now()}`,
        },
      });
      toast.success(t('transactions.reversalSuccess'));
      setReversalReason('');
      await loadLineage();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('transactions.reversalError'));
    } finally {
      setIsReversing(false);
    }
  };

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/transactions"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t('transactions.backToHub')}
          </Link>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {t('transactions.detailTitle', { id: transactionId })}
          </h1>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1420] p-8 text-center text-sm text-slate-400 dark:text-slate-500">
          {t('transactions.loadingLineage')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <DocumentLineageTree root={lineage} />
          </div>

          <PermissionGate permission="transactions.transaction.reverse">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1420] p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2 text-red-700 dark:text-rose-400">
                <RotateCcw className="h-5 w-5" />
                <h3 className="font-bold">{t('transactions.reversalTitle')}</h3>
              </div>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                {t('transactions.reversalDesc')}
              </p>
              <form onSubmit={handleReverse} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('transactions.reversalReasonLabel')}
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    placeholder={t('transactions.reversalReasonPlaceholder')}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isReversing}
                  className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {isReversing
                    ? t('transactions.reversalSubmitting')
                    : t('transactions.reversalSubmit')}
                </button>
              </form>
            </div>
          </PermissionGate>
        </div>
      )}
    </div>
  );
}


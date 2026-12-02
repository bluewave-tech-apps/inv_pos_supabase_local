/**
 * Unified Enterprise Transactions Table Component
 * Feature: 010-transactions-management (US10: T072)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight } from 'lucide-react';
import type { UnifiedTransactionItem } from '../services/transactions-query.service';

interface TransactionTableProps {
  items: UnifiedTransactionItem[];
  loading?: boolean;
}

export const TransactionTable: React.FC<TransactionTableProps> = ({ items, loading }) => {
  const { t } = useTranslation();

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border bg-muted text-xs font-semibold uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">{t('transactions.colDocument')}</th>
            <th className="px-4 py-3">{t('transactions.colCategory')}</th>
            <th className="px-4 py-3">{t('transactions.colType')}</th>
            <th className="px-4 py-3">{t('transactions.colCounterparty')}</th>
            <th className="px-4 py-3 text-right">{t('transactions.colAmount')}</th>
            <th className="px-4 py-3">{t('transactions.colStatus')}</th>
            <th className="px-4 py-3">{t('transactions.colDate')}</th>
            <th className="px-4 py-3 text-right">{t('transactions.colLineage')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {loading ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-slate-400 dark:text-slate-500">
                {t('transactions.loadingFeed')}
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-slate-400 dark:text-slate-500">
                {t('transactions.emptyFeed')}
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr
                key={item.uid}
                className="hover:bg-secondary/80 transition-colors"
              >
                <td className="px-4 py-3 font-mono font-semibold text-indigo-600 dark:text-amber-400">
                  {item.documentNumber}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {item.category}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                  {item.documentType}
                </td>
                <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                  {item.counterpartyName || '—'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-foreground">
                  {item.amount ? `$${Number(item.amount).toFixed(2)}` : '—'}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.status === 'REVERSED' || item.status === 'CANCELLED'
                        ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border border-red-200/60 dark:border-red-500/20'
                        : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-500/20'
                    }`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right">
                  {item.category === 'SALES' && (
                    <Link
                      to="/transactions/$transactionId"
                      params={{ transactionId: item.documentId }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-amber-400 hover:text-indigo-800 dark:hover:text-primary-text"
                    >
                      {t('transactions.traceAction')} <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};


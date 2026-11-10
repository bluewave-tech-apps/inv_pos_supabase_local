/**
 * Unified Enterprise Transactions Table Component
 * Feature: 010-transactions-management (US10: T072)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import type { UnifiedTransactionItem } from '../services/transactions-query.service';

interface TransactionTableProps {
  items: UnifiedTransactionItem[];
  loading?: boolean;
}

export const TransactionTable: React.FC<TransactionTableProps> = ({ items, loading }) => {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
          <tr>
            <th className="px-4 py-3">Document #</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3">Counterparty / Ref</th>
            <th className="px-4 py-3 text-right">Amount</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3 text-right">Lineage</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                Loading unified transaction ledger...
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                No matching transactions found.
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.uid} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono font-semibold text-indigo-600">
                  {item.documentNumber}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {item.category}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">
                  {item.documentType}
                </td>
                <td className="px-4 py-3 text-slate-800">{item.counterpartyName || '—'}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">
                  {item.amount ? `$${Number(item.amount).toFixed(2)}` : '—'}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.status === 'REVERSED'
                        ? 'bg-red-50 text-red-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {new Date(item.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-right">
                  {item.category === 'SALES' && (
                    <Link
                      to="/transactions/$transactionId"
                      params={{ transactionId: item.documentId }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      Trace <ArrowUpRight className="h-3.5 w-3.5" />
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


/**
 * Customer Aging Balance Table Component
 * Feature: 010-transactions-management (US8: T060)
 */

import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface CustomerAgingRow {
  customerId: string;
  customerCode: string;
  customerName: string;
  creditLimit: string;
  currentBalanceColumn: string;
  ledgerDerivedOutstanding: string;
  activeStoreCredits: string;
  netReceivable: string;
  isReconciled: boolean;
  aging: {
    current_0_30: string;
    days_31_60: string;
    days_61_90: string;
    days_over_90: string;
  };
}

interface CustomerBalanceTableProps {
  rows: CustomerAgingRow[];
  loading?: boolean;
}

export const CustomerBalanceTable: React.FC<CustomerBalanceTableProps> = ({
  rows,
  loading,
}) => {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Customer</th>
            <th className="px-4 py-3 text-right">0–30 Days</th>
            <th className="px-4 py-3 text-right">31–60 Days</th>
            <th className="px-4 py-3 text-right">61–90 Days</th>
            <th className="px-4 py-3 text-right">&gt;90 Days</th>
            <th className="px-4 py-3 text-right">Total Open</th>
            <th className="px-4 py-3 text-right">Store Credits</th>
            <th className="px-4 py-3 text-right">Net Receivable</th>
            <th className="px-4 py-3 text-center">Ledger Sync</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr>
              <td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                Calculating aging balances...
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
                No customer accounts found.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.customerId} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{row.customerName}</div>
                  <div className="font-mono text-xs text-muted-foreground">{row.customerCode}</div>
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  ${Number(row.aging.current_0_30).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  ${Number(row.aging.days_31_60).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right text-amber-700">
                  ${Number(row.aging.days_61_90).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right font-medium text-red-600">
                  ${Number(row.aging.days_over_90).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">
                  ${Number(row.ledgerDerivedOutstanding).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right text-emerald-600">
                  ${Number(row.activeStoreCredits).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right font-bold text-indigo-700">
                  ${Number(row.netReceivable).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-center">
                  {row.isReconciled ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Synced
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                      <AlertCircle className="h-3.5 w-3.5" /> Drift
                    </span>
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


/**
 * Reconciliation Discrepancy Dashboard Component
 * Feature: 010-transactions-management (US11: T077)
 */

import React from 'react';
import { CheckCircle2, AlertTriangle, Database, DollarSign } from 'lucide-react';

interface ReconciliationDashboardProps {
  inventoryReport: {
    reconciliationNumber: string;
    warehouseId: string;
    status: string;
    isBalanced: boolean;
    totalItemsChecked: number;
    discrepantItemsCount: number;
    discrepancies: Array<{
      inventoryItemId: string;
      stockStatus: string;
      balanceOnHand: string;
      ledgerCalculatedOnHand: string;
      varianceQuantity: string;
    }>;
  } | null;
  financialReport: {
    isBalanced: boolean;
    totalInvoicesChecked: number;
    invoiceDiscrepanciesCount: number;
    invoiceDiscrepancies: Array<{
      invoiceId: string;
      invoiceNumber: string;
      grandTotal: string;
      recordedPaidAmount: string;
      allocatedPaymentsSum: string;
      variance: string;
    }>;
    totalCustomersChecked: number;
    customerBalanceDiscrepanciesCount: number;
  } | null;
  onRunInventoryReconciliation: () => void;
  onRunFinancialReconciliation: () => void;
  isRunning?: boolean;
}

export const ReconciliationDashboard: React.FC<ReconciliationDashboardProps> = ({
  inventoryReport,
  financialReport,
  onRunInventoryReconciliation,
  onRunFinancialReconciliation,
  isRunning,
}) => {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Inventory Ledger vs StockBalance Card */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Inventory Ledger vs. Live Stock Balances
              </h3>
              <p className="text-xs text-slate-500">
                Verifies SUM(quantity_in - quantity_out) == quantity_on_hand
              </p>
            </div>
          </div>
          <button
            onClick={onRunInventoryReconciliation}
            disabled={isRunning}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Run Stock Audit
          </button>
        </div>

        {inventoryReport ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs">
              <span>
                Run: <b className="font-mono">{inventoryReport.reconciliationNumber}</b> (Checked:{' '}
                <b>{inventoryReport.totalItemsChecked}</b>)
              </span>
              {inventoryReport.isBalanced ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> 100% Balanced
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-red-600">
                  <AlertTriangle className="h-4 w-4" /> {inventoryReport.discrepantItemsCount} Drift(s)
                </span>
              )}
            </div>

            {inventoryReport.discrepancies.length > 0 && (
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-red-50 text-red-800">
                  <tr>
                    <th className="p-2">Item ID</th>
                    <th className="p-2">Status</th>
                    <th className="p-2 text-right">Live Balance</th>
                    <th className="p-2 text-right">Ledger Calc</th>
                    <th className="p-2 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {inventoryReport.discrepancies.map((d, i) => (
                    <tr key={i}>
                      <td className="p-2 font-mono">#{d.inventoryItemId}</td>
                      <td className="p-2">{d.stockStatus}</td>
                      <td className="p-2 text-right">{d.balanceOnHand}</td>
                      <td className="p-2 text-right">{d.ledgerCalculatedOnHand}</td>
                      <td className="p-2 text-right font-bold text-red-600">
                        {d.varianceQuantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-400">
            Click &quot;Run Stock Audit&quot; to verify mathematical consistency.
          </p>
        )}
      </div>

      {/* Financial Payment & Invoice Settlement Card */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Financial Payment & Invoice Settlement Audit
              </h3>
              <p className="text-xs text-slate-500">
                Verifies Invoice Paid Amount == SUM(Allocations) & Customer Balances
              </p>
            </div>
          </div>
          <button
            onClick={onRunFinancialReconciliation}
            disabled={isRunning}
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Run Financial Audit
          </button>
        </div>

        {financialReport ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs">
              <span>
                Invoices Checked: <b>{financialReport.totalInvoicesChecked}</b> | Customers Checked:{' '}
                <b>{financialReport.totalCustomersChecked}</b>
              </span>
              {financialReport.isBalanced ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> 100% Balanced
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-red-600">
                  <AlertTriangle className="h-4 w-4" />{' '}
                  {financialReport.invoiceDiscrepanciesCount +
                    financialReport.customerBalanceDiscrepanciesCount}{' '}
                  Discrepancies
                </span>
              )}
            </div>

            {financialReport.invoiceDiscrepancies.length > 0 && (
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-red-50 text-red-800">
                  <tr>
                    <th className="p-2">Invoice #</th>
                    <th className="p-2 text-right">Recorded Paid</th>
                    <th className="p-2 text-right">Allocated Sum</th>
                    <th className="p-2 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {financialReport.invoiceDiscrepancies.map((inv) => (
                    <tr key={inv.invoiceId}>
                      <td className="p-2 font-mono">{inv.invoiceNumber}</td>
                      <td className="p-2 text-right">${inv.recordedPaidAmount}</td>
                      <td className="p-2 text-right">${inv.allocatedPaymentsSum}</td>
                      <td className="p-2 text-right font-bold text-red-600">
                        ${inv.variance}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-400">
            Click &quot;Run Financial Audit&quot; to verify invoice and payment allocations.
          </p>
        )}
      </div>
    </div>
  );
};


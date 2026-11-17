/**
 * Reconciliation Discrepancy Dashboard Component
 * Feature: 010-transactions-management (US11: T077)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertTriangle, Database, DollarSign } from 'lucide-react';

interface WarehouseOption {
  id: string;
  name: string;
  warehouseCode: string;
  branchName?: string;
}

interface ReconciliationDashboardProps {
  warehouses?: WarehouseOption[];
  selectedWarehouseId?: string;
  onWarehouseChange?: (warehouseId: string) => void;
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
  warehouses = [],
  selectedWarehouseId = '',
  onWarehouseChange,
  inventoryReport,
  financialReport,
  onRunInventoryReconciliation,
  onRunFinancialReconciliation,
  isRunning,
}) => {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Inventory Ledger vs StockBalance Card */}
      <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1420] p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-indigo-600 dark:text-amber-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('transactions.stockReconTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('transactions.stockReconDesc')}
              </p>
            </div>
          </div>
          <button
            onClick={onRunInventoryReconciliation}
            disabled={isRunning || !selectedWarehouseId}
            className="rounded-lg bg-indigo-600 dark:bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-indigo-700 dark:hover:bg-amber-400 disabled:opacity-50"
          >
            {t('transactions.runStockAudit')}
          </button>
        </div>

        {onWarehouseChange && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
              {t('transactions.selectWarehouse')}:
            </label>
            <select
              value={selectedWarehouseId}
              onChange={(e) => onWarehouseChange(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              {warehouses.length === 0 ? (
                <option value="">{t('transactions.noWarehouses')}</option>
              ) : (
                warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                    {wh.branchName ? ` — ${wh.branchName}` : ''}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        {inventoryReport ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3 text-xs text-slate-700 dark:text-slate-300">
              <span>
                {t('transactions.runLabel')}:{' '}
                <b className="font-mono">{inventoryReport.reconciliationNumber}</b> (
                {t('transactions.checkedLabel')}: <b>{inventoryReport.totalItemsChecked}</b>)
              </span>
              {inventoryReport.isBalanced ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> {t('transactions.balancedLabel')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-4 w-4" />{' '}
                  {t('transactions.driftsLabel', { count: inventoryReport.discrepantItemsCount })}
                </span>
              )}
            </div>

            {inventoryReport.discrepancies.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b dark:border-slate-800 bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-400">
                    <tr>
                      <th className="p-2">{t('transactions.colItemId')}</th>
                      <th className="p-2">{t('transactions.colStockStatus')}</th>
                      <th className="p-2 text-right">{t('transactions.colLiveBalance')}</th>
                      <th className="p-2 text-right">{t('transactions.colLedgerCalc')}</th>
                      <th className="p-2 text-right">{t('transactions.colVariance')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-800">
                    {inventoryReport.discrepancies.map((d, i) => (
                      <tr key={i} className="text-slate-800 dark:text-slate-200">
                        <td className="p-2 font-mono">#{d.inventoryItemId}</td>
                        <td className="p-2">{d.stockStatus}</td>
                        <td className="p-2 text-right">{d.balanceOnHand}</td>
                        <td className="p-2 text-right">{d.ledgerCalculatedOnHand}</td>
                        <td className="p-2 text-right font-bold text-red-600 dark:text-red-400">
                          {d.varianceQuantity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
            {t('transactions.stockEmptyPrompt')}
          </p>
        )}
      </div>

      {/* Financial Payment & Invoice Settlement Card */}
      <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1420] p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t('transactions.financialReconTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('transactions.financialReconDesc')}
              </p>
            </div>
          </div>
          <button
            onClick={onRunFinancialReconciliation}
            disabled={isRunning}
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {t('transactions.runFinancialAudit')}
          </button>
        </div>

        {financialReport ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3 text-xs text-slate-700 dark:text-slate-300">
              <span>
                {t('transactions.invoicesChecked')}: <b>{financialReport.totalInvoicesChecked}</b> |{' '}
                {t('transactions.customersChecked')}: <b>{financialReport.totalCustomersChecked}</b>
              </span>
              {financialReport.isBalanced ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> {t('transactions.balancedLabel')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-4 w-4" />{' '}
                  {t('transactions.discrepanciesLabel', {
                    count:
                      financialReport.invoiceDiscrepanciesCount +
                      financialReport.customerBalanceDiscrepanciesCount,
                  })}
                </span>
              )}
            </div>

            {financialReport.invoiceDiscrepancies.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b dark:border-slate-800 bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-400">
                    <tr>
                      <th className="p-2">{t('transactions.colInvoiceNum')}</th>
                      <th className="p-2 text-right">{t('transactions.colRecordedPaid')}</th>
                      <th className="p-2 text-right">{t('transactions.colAllocatedSum')}</th>
                      <th className="p-2 text-right">{t('transactions.colVariance')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-800">
                    {financialReport.invoiceDiscrepancies.map((inv) => (
                      <tr key={inv.invoiceId} className="text-slate-800 dark:text-slate-200">
                        <td className="p-2 font-mono">{inv.invoiceNumber}</td>
                        <td className="p-2 text-right">${inv.recordedPaidAmount}</td>
                        <td className="p-2 text-right">${inv.allocatedPaymentsSum}</td>
                        <td className="p-2 text-right font-bold text-red-600 dark:text-red-400">
                          ${inv.variance}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
            {t('transactions.financialEmptyPrompt')}
          </p>
        )}
      </div>
    </div>
  );
};


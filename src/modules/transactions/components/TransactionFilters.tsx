/**
 * Unified Transactions Filter Toolbar Component
 * Feature: 010-transactions-management (US10: T072)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Filter } from 'lucide-react';

interface TransactionFiltersProps {
  search: string;
  onSearchChange: (val: string) => void;
  category: string;
  onCategoryChange: (val: string) => void;
  status: string;
  onStatusChange: (val: string) => void;
}

export const TransactionFilters: React.FC<TransactionFiltersProps> = ({
  search,
  onSearchChange,
  category,
  onCategoryChange,
  status,
  onStatusChange,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1420] p-4 shadow-sm">
      <div className="relative flex-1 min-w-[220px]">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('transactions.searchPlaceholder')}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-4 w-4 text-slate-400 dark:text-slate-500" />
        <select
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:border-amber-500 focus:outline-none"
        >
          <option value="">{t('transactions.allCategories')}</option>
          <option value="SALES">{t('transactions.catSales')}</option>
          <option value="RETURN">{t('transactions.catReturn')}</option>
          <option value="PURCHASING">{t('transactions.catPurchasing')}</option>
          <option value="FINANCIAL">{t('transactions.catFinancial')}</option>
          <option value="INVENTORY">{t('transactions.catInventory')}</option>
          <option value="TRANSFER">{t('transactions.catTransfer')}</option>
        </select>

        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:border-amber-500 focus:outline-none"
        >
          <option value="">{t('transactions.allStatuses')}</option>
          <option value="POSTED">{t('transactions.statusPosted')}</option>
          <option value="COMPLETED">{t('transactions.statusCompleted')}</option>
          <option value="SUBMITTED">{t('transactions.statusSubmitted')}</option>
          <option value="REVERSED">{t('transactions.statusReversed')}</option>
        </select>
      </div>
    </div>
  );
};


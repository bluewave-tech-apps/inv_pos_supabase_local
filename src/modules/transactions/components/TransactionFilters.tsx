/**
 * Unified Transactions Filter Toolbar Component
 * Feature: 010-transactions-management (US10: T072)
 */

import React from 'react';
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
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="relative flex-1 min-w-[220px]">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search document number (INV, POS, SRN, PRN, CPY...)"
          className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-2">
        <Filter className="h-4 w-4 text-slate-400" />
        <select
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Categories</option>
          <option value="SALES">Sales</option>
          <option value="RETURN">Returns & Exchanges</option>
          <option value="PURCHASING">Purchasing</option>
          <option value="FINANCIAL">Financial Payments</option>
          <option value="INVENTORY">Inventory Movements</option>
          <option value="TRANSFER">Stock Transfers</option>
        </select>

        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="POSTED">Posted</option>
          <option value="COMPLETED">Completed</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="REVERSED">Reversed</option>
        </select>
      </div>
    </div>
  );
};


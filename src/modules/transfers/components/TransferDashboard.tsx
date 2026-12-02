/**
 * Transfer Dashboard, KPI Overview & Filterable Registry
 * Feature: 011-inventory-transfers (US10: T071 & US1: T020)
 */

import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Truck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Search,
  Filter,
  ShieldCheck,
  BarChart3,
  Settings,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';

export interface TransferSummaryRow {
  id: string;
  transferNumber: string;
  status: string;
  priority: string;
  createdAt: string;
  sourceWarehouse: { id: string; warehouseCode: string; name: string };
  destinationWarehouse: { id: string; warehouseCode: string; name: string };
  requestedBy: { id: string; firstName: string; lastName: string; employeeNumber: string };
  itemsCount: number;
  dispatchesCount: number;
  receiptsCount: number;
  exceptionsCount: number;
}

export interface TransferDashboardProps {
  transfers: TransferSummaryRow[];
  kpis?: {
    pendingApprovalsCount: number;
    activeInTransitCount: number;
    overdueInTransitCount: number;
    openExceptionsCount: number;
    completedLast30DaysCount: number;
    totalInTransitValuation: string | null;
  };
}

export const TransferDashboard: React.FC<TransferDashboardProps> = ({
  transfers,
  kpis,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredTransfers = transfers.filter((trf) => {
    const matchesStatus = statusFilter === 'ALL' || trf.status === statusFilter;
    const matchesSearch =
      !searchTerm.trim() ||
      trf.transferNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      trf.sourceWarehouse.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      trf.destinationWarehouse.name.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header & Action Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ArrowRightLeft className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Enterprise Inventory Transfers
            </h1>
            <p className="text-xs text-muted-foreground">
              Three-Step Custody Workflow • Singleton Virtual Transit Warehouse • Non-Silent Discrepancy Reconciliation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory/transfers/approvals"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <ShieldCheck className="h-4 w-4 text-amber-600" />
            Approvals ({kpis?.pendingApprovalsCount ?? 0})
          </Link>
          <Link
            to="/inventory/transfers/exceptions"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Exceptions ({kpis?.openExceptionsCount ?? 0})
          </Link>
          <Link
            to="/inventory/transfers/reports"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <BarChart3 className="h-4 w-4 text-indigo-600" />
            Aging & Reports
          </Link>
          <Link
            to="/inventory/transfers/settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Settings className="h-4 w-4 text-slate-600" />
            Settings
          </Link>
          <Link
            to="/inventory/transfers/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Transfer Request
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Pending Approval</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {kpis?.pendingApprovalsCount ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Active In-Transit</span>
            <Truck className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-blue-700">
            {kpis?.activeInTransitCount ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Overdue In-Transit (SLA)</span>
            <AlertTriangle className="h-4 w-4 text-orange-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-orange-600">
            {kpis?.overdueInTransitCount ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Open Investigations</span>
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-red-600">
            {kpis?.openExceptionsCount ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Completed (30d)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            {kpis?.completedLast30DaysCount ?? 0}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search transfer number, source, or destination warehouse..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">DRAFT</option>
            <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
            <option value="APPROVED">APPROVED</option>
            <option value="PARTIALLY_PICKED">PARTIALLY_PICKED</option>
            <option value="PICKED">PICKED</option>
            <option value="PARTIALLY_DISPATCHED">PARTIALLY_DISPATCHED</option>
            <option value="IN_TRANSIT">IN_TRANSIT</option>
            <option value="PARTIALLY_RECEIVED">PARTIALLY_RECEIVED</option>
            <option value="RECEIVED">RECEIVED</option>
            <option value="UNDER_INVESTIGATION">UNDER_INVESTIGATION</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>
      </div>

      {/* Transfers Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Transfer #</th>
              <th className="px-4 py-3">Origin Warehouse</th>
              <th className="px-4 py-3">Destination Warehouse</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-center">Items</th>
              <th className="px-4 py-3 text-center">Dispatches</th>
              <th className="px-4 py-3 text-center">Receipts</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredTransfers.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                  No transfers match your current filters.
                </td>
              </tr>
            ) : (
              filteredTransfers.map((trf) => (
                <tr key={trf.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-indigo-600">
                    <Link
                      to="/inventory/transfers/$transferId"
                      params={{ transferId: trf.id }}
                      className="hover:underline"
                    >
                      {trf.transferNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    [{trf.sourceWarehouse.warehouseCode}] {trf.sourceWarehouse.name}
                  </td>
                  <td className="px-4 py-3">
                    [{trf.destinationWarehouse.warehouseCode}] {trf.destinationWarehouse.name}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {trf.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700">
                      {trf.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-mono">{trf.itemsCount}</td>
                  <td className="px-4 py-3 text-center font-mono">{trf.dispatchesCount}</td>
                  <td className="px-4 py-3 text-center font-mono">{trf.receiptsCount}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to="/inventory/transfers/$transferId"
                      params={{ transferId: trf.id }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Inspect
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};


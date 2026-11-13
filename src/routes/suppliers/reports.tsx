/**
 * Supplier Reports & Compliance Analytics Dashboard Route
 * Feature: 009-supplier-management (US10: T083)
 * @module routes/suppliers/reports
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  FileSpreadsheet,
  Building2,
  CheckCircle2,
  Clock,
  ShieldAlert,
  AlertTriangle,
  DollarSign,
  Award,
  Download,
  RotateCw,
} from 'lucide-react';
import {
  getSupplierAnalyticsDashboardServerFn,
  getSupplierSpendSummaryServerFn,
  getSupplierComplianceMatrixServerFn,
  getSupplierLeaderboardServerFn,
  exportSupplierReportServerFn,
} from '@/modules/suppliers/api/supplier-reports.api';
import { SupplierSpendChart } from '@/modules/suppliers/components/reports/SupplierSpendChart';
import { SpendByCategoryWidget } from '@/modules/suppliers/components/reports/SpendByCategoryWidget';
import { ComplianceMatrixTable } from '@/modules/suppliers/components/reports/ComplianceMatrixTable';
import { VendorLeaderboardTable } from '@/modules/suppliers/components/reports/VendorLeaderboardTable';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';
import type {
  SupplierAnalyticsDashboardDTO,
  SupplierSpendSummaryDTO,
  SupplierComplianceMatrixRowDTO,
  SupplierPerformanceLeaderboardItemDTO,
} from '@/modules/suppliers/types/supplier.types';

export const Route = createFileRoute('/suppliers/reports')({
  component: SupplierReportsPage,
});

function SupplierReportsPage() {
  const companyCurrency = useCompanyCurrency();
  const [activeReportTab, setActiveReportTab] = useState<'spend' | 'compliance' | 'leaderboard'>('spend');

  // Query: Analytics Dashboard
  const {
    data: dashboard,
    isLoading: isDashboardLoading,
    refetch: refetchDashboard,
  } = useQuery({
    queryKey: ['supplier-analytics-dashboard'],
    queryFn: async () => {
      return (await getSupplierAnalyticsDashboardServerFn({})) as SupplierAnalyticsDashboardDTO;
    },
  });

  // Query: Spend Summary
  const {
    data: spendSummaries = [],
    isLoading: isSpendLoading,
  } = useQuery({
    queryKey: ['supplier-spend-summary'],
    queryFn: async () => {
      return (await getSupplierSpendSummaryServerFn({})) as SupplierSpendSummaryDTO[];
    },
  });

  // Query: Compliance Matrix
  const {
    data: complianceRows = [],
    isLoading: isComplianceLoading,
  } = useQuery({
    queryKey: ['supplier-compliance-matrix'],
    queryFn: async () => {
      return (await getSupplierComplianceMatrixServerFn({})) as SupplierComplianceMatrixRowDTO[];
    },
  });

  // Query: Leaderboard
  const {
    data: topSuppliers = [],
    isLoading: isLeaderboardLoading,
  } = useQuery({
    queryKey: ['supplier-leaderboard'],
    queryFn: async () => {
      return (await getSupplierLeaderboardServerFn({})) as SupplierPerformanceLeaderboardItemDTO[];
    },
  });

  // Mutation: Export CSV
  const exportMutation = useMutation({
    mutationFn: async (reportType: 'SPEND' | 'COMPLIANCE' | 'LEADERBOARD') => {
      return await exportSupplierReportServerFn({
        data: {
          reportType,
          format: 'CSV',
        },
      });
    },
    onSuccess: (result) => {
      if (!result?.data) return;
      // Trigger browser file download
      const blob = new Blob([result.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', result.filename || 'supplier_report.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },
  });

  const totalSpendNum = parseFloat(dashboard?.totalYtdSpendAmount || '0') || 0;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-muted-foreground">
            <Link to="/suppliers">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back to Supplier Directory
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Supplier Reports & Analytics
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Executive vendor spend breakdown, statutory compliance matrices, and performance rankings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchDashboard()}
            className="h-9 gap-1.5"
            disabled={isDashboardLoading}
          >
            <RotateCw className={`h-3.5 w-3.5 ${isDashboardLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </Button>
          <Button
            size="sm"
            onClick={() => exportMutation.mutate(activeReportTab.toUpperCase() as any)}
            disabled={exportMutation.isPending}
            className="h-9 gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportMutation.isPending ? 'Exporting...' : 'Export CSV'}</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">Total Vendors</span>
              <Building2 className="h-4 w-4 text-primary" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {dashboard?.totalSuppliersCount ?? '-'}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {dashboard?.activeSuppliersCount ?? 0} active vendors
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">Pending Review</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {dashboard?.pendingApprovalCount ?? 0}
            </div>
            <p className="text-[10px] text-muted-foreground">Awaiting approval</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">Non-Compliant</span>
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {dashboard?.nonCompliantCount ?? 0}
            </div>
            <p className="text-[10px] text-muted-foreground">Missing / expired CR/Tax</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">Expiring &le; 30d</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {dashboard?.expiringDocuments30dCount ?? 0}
            </div>
            <p className="text-[10px] text-muted-foreground">Documents need renewal</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">Total Spend</span>
              <DollarSign className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-lg font-bold font-mono text-foreground truncate">
              {totalSpendNum.toLocaleString(undefined, { maximumFractionDigits: 0 })} {companyCurrency.code}
            </div>
            <p className="text-[10px] text-muted-foreground">Approved purchase orders</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">Avg Rating</span>
              <Award className="h-4 w-4 text-primary" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {dashboard?.averageEvaluationScore ? `${dashboard.averageEvaluationScore}/100` : 'N/A'}
            </div>
            <p className="text-[10px] text-muted-foreground">Across evaluated suppliers</p>
          </CardContent>
        </Card>
      </div>

      {/* Spend Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <SupplierSpendChart spendSummaries={spendSummaries} />
        </div>
        <div>
          <SpendByCategoryWidget spendByCategory={dashboard?.spendByCategory || []} />
        </div>
      </div>

      {/* Sub-Section Navigation Tabs */}
      <div className="border-b border-border">
        <nav className="flex space-x-2">
          <button
            onClick={() => setActiveReportTab('spend')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
              activeReportTab === 'spend'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Procurement Spend Analysis
          </button>
          <button
            onClick={() => setActiveReportTab('compliance')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
              activeReportTab === 'compliance'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Statutory Compliance Matrix ({complianceRows.length})
          </button>
          <button
            onClick={() => setActiveReportTab('leaderboard')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
              activeReportTab === 'leaderboard'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Performance Leaderboard ({topSuppliers.length})
          </button>
        </nav>
      </div>

      {/* Tab Views */}
      <div>
        {activeReportTab === 'compliance' && (
          <ComplianceMatrixTable
            rows={complianceRows}
            onExportCsv={() => exportMutation.mutate('COMPLIANCE')}
            isExporting={exportMutation.isPending}
          />
        )}

        {activeReportTab === 'leaderboard' && (
          <VendorLeaderboardTable
            topSuppliers={topSuppliers}
            onExportCsv={() => exportMutation.mutate('LEADERBOARD')}
            isExporting={exportMutation.isPending}
          />
        )}

        {activeReportTab === 'spend' && (
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold tracking-tight text-foreground">
                  Vendor Spend Ledger & Share
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Aggregated historical purchasing volume and average order size
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => exportMutation.mutate('SPEND')}
                disabled={exportMutation.isPending}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Spend CSV</span>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 border-b">
                    <tr>
                      <th className="text-left font-medium p-3">Supplier</th>
                      <th className="text-left font-medium p-3">Category</th>
                      <th className="text-right font-medium p-3">Purchase Orders</th>
                      <th className="text-right font-medium p-3">Total Spend</th>
                      <th className="text-right font-medium p-3">Avg Order Value</th>
                      <th className="text-right font-medium p-3">Spend Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {spendSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          No procurement spend recorded.
                        </td>
                      </tr>
                    ) : (
                      spendSummaries.map((item) => (
                        <tr key={item.supplierId} className="hover:bg-muted/30">
                          <td className="p-3">
                            <div className="flex flex-col">
                              <span className="font-semibold text-foreground">
                                {item.supplierName}
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {item.supplierCode}
                              </span>
                            </div>
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {item.categoryName || 'Uncategorized'}
                          </td>
                          <td className="p-3 text-right font-mono">
                            {item.totalPurchaseOrders}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-foreground">
                            {parseFloat(item.totalSpendAmount).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            {item.currencyCode}
                          </td>
                          <td className="p-3 text-right font-mono text-muted-foreground">
                            {parseFloat(item.averageOrderValue).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            {item.currencyCode}
                          </td>
                          <td className="p-3 text-right font-mono font-semibold text-primary">
                            {item.spendSharePercent.toFixed(1)}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

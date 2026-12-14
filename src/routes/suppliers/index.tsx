/**
 * Suppliers Catalog Main List View
 * Feature: 009-supplier-management (US1: T019)
 * @module routes/suppliers/index
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Plus,
  Search,
  RefreshCw,
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import { listSuppliersServerFn, listSupplierCategoriesServerFn } from '@/modules/suppliers/api/suppliers.api';
import { SupplierTable } from '@/modules/suppliers/components/list/SupplierTable';
import { useSupplierListStore } from '@/modules/suppliers/stores/supplier-list.store';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import type { SupplierStatus } from '@/modules/suppliers/types/supplier.types';

export const Route = createFileRoute('/suppliers/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('suppliers:seo.indexTitle'),
      description: i18n.t('suppliers:seo.indexDesc'),
      path: '/suppliers',
    }),
  }),
  component: SuppliersCatalogPage,
});

function SuppliersCatalogPage() {
  const { t, i18n: activeI18n } = useTranslation('suppliers');
  const { hasPermission } = useAuthorization();
  const {
    search,
    status,
    categoryId,
    page,
    limit,
    sortBy,
    sortOrder,
    setSearch,
    setStatus,
    setCategoryId,
    setPage,
    setSorting,
    resetFilters,
  } = useSupplierListStore();

  // 1. Fetch categories for filter dropdown
  const { data: categories = [] } = useQuery({
    queryKey: ['supplier-categories'],
    queryFn: () => listSupplierCategoriesServerFn({ data: undefined }),
  });

  // 2. Fetch suppliers list + tenant-wide summary
  const {
    data: result,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['suppliers-list', search, status, categoryId, page, limit, sortBy, sortOrder],
    queryFn: () =>
      listSuppliersServerFn({
        data: {
          search: search || undefined,
          status: status !== 'ALL' ? (status as SupplierStatus) : undefined,
          categoryId: categoryId !== 'ALL' ? categoryId : undefined,
          page,
          limit,
          sortBy,
          sortOrder,
        },
      }),
  });

  const suppliers = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = result?.totalPages ?? 1;

  // Tenant-wide KPI counts (independent of current pagination slice)
  const summary = result?.summary;
  const totalDirectoryCount = summary?.total ?? total;
  const activeCount =
    summary?.active ?? suppliers.filter((s) => s.status === 'ACTIVE').length;
  const pendingCount =
    summary?.pendingApproval ??
    suppliers.filter((s) => s.status === 'PENDING_APPROVAL').length;
  const nonCompliantCount =
    summary?.nonCompliant ??
    suppliers.filter(
      (s) => s.complianceStatus === 'NON_COMPLIANT' || s.complianceStatus === 'EXPIRED_DOCUMENTS'
    ).length;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header & Quick Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Truck className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('listPage.heading')}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {t('listPage.description')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasPermission('suppliers.reports.view') && (
            <Button variant="outline" size="sm" asChild>
              <Link to="/suppliers/reports">
                <FileSpreadsheet className="h-4 w-4 me-1.5" />
                {t('listPage.reportsButton')}
              </Link>
            </Button>
          )}

          {hasPermission('suppliers.supplier.create') && (
            <Button size="sm" asChild>
              <Link to="/suppliers/new">
                <Plus className="h-4 w-4 me-1.5" />
                {t('newSupplier')}
              </Link>
            </Button>
          )}
        </div>
      </div>

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-destructive/10 text-destructive border border-destructive/20 text-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error instanceof Error ? error.message : t('reports.loadError')}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-7 text-xs">
            {t('reports.retry')}
          </Button>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('listPage.kpi.totalTitle')}
            </CardTitle>
            <Truck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">
              {formatLocaleNumber(totalDirectoryCount, activeI18n.language)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t('listPage.kpi.totalSubtitle')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('listPage.kpi.activeTitle')}
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-emerald-600">
              {formatLocaleNumber(activeCount, activeI18n.language)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t('listPage.kpi.activeSubtitle')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('listPage.kpi.pendingTitle')}
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-amber-600">
              {formatLocaleNumber(pendingCount, activeI18n.language)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t('listPage.kpi.pendingSubtitle')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t('listPage.kpi.riskTitle')}
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-rose-600">
              {formatLocaleNumber(nonCompliantCount, activeI18n.language)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t('listPage.kpi.riskSubtitle')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('listPage.searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-9 h-9"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Status Filter */}
              <select
                className="h-9 px-3 rounded-md border border-input bg-transparent text-xs text-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                value={status}
                onChange={(e) => setStatus(e.target.value as SupplierStatus | 'ALL')}
              >
                <option value="ALL">{t('listPage.allStatuses')}</option>
                <option value="DRAFT">{t('enums.supplierStatus.DRAFT')}</option>
                <option value="PENDING_APPROVAL">{t('enums.supplierStatus.PENDING_APPROVAL')}</option>
                <option value="ACTIVE">{t('enums.supplierStatus.ACTIVE')}</option>
                <option value="INACTIVE">{t('enums.supplierStatus.INACTIVE')}</option>
                <option value="SUSPENDED">{t('enums.supplierStatus.SUSPENDED')}</option>
                <option value="BLOCKED">{t('enums.supplierStatus.BLOCKED')}</option>
              </select>

              {/* Category Filter */}
              <select
                className="h-9 px-3 rounded-md border border-input bg-transparent text-xs text-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="ALL">{t('listPage.allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {(search || status !== 'ALL' || categoryId !== 'ALL') && (
                <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 text-xs">
                  {t('common.reset')}
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-9"
                title={t('common.refresh')}
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Supplier Data Table */}
      <SupplierTable
        suppliers={suppliers}
        total={total}
        page={page}
        limit={limit}
        totalPages={totalPages}
        isLoading={isLoading}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(field) => {
          if (sortBy === field) {
            setSorting(field, sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            setSorting(field, 'asc');
          }
        }}
        onPageChange={(p) => setPage(p)}
      />
    </div>
  );
}


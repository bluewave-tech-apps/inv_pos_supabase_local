/**
 * Suppliers Catalog Main List View
 * Feature: 009-supplier-management (US1: T019)
 * @module routes/suppliers/index
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Plus,
  Search,
  Filter,
  RefreshCw,
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSpreadsheet,
} from 'lucide-react';
import { listSuppliersServerFn, listSupplierCategoriesServerFn } from '@/modules/suppliers/api/suppliers.api';
import { SupplierTable } from '@/modules/suppliers/components/list/SupplierTable';
import { useSupplierListStore } from '@/modules/suppliers/stores/supplier-list.store';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import type { SupplierStatus } from '@/modules/suppliers/types/supplier.types';

export const Route = createFileRoute('/suppliers/')({
  component: SuppliersCatalogPage,
});

function SuppliersCatalogPage() {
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

  // 2. Fetch suppliers list
  const {
    data: result,
    isLoading,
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

  // Compute summary stats
  const activeCount = suppliers.filter((s) => s.status === 'ACTIVE').length;
  const pendingCount = suppliers.filter((s) => s.status === 'PENDING_APPROVAL').length;
  const nonCompliantCount = suppliers.filter(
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
              Suppliers & Vendors
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Central vendor master data, statutory compliance, volume pricing, and performance scorecards.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasPermission('suppliers.reports.view') && (
            <Button variant="outline" size="sm" asChild>
              <Link to="/suppliers/reports">
                <FileSpreadsheet className="h-4 w-4 mr-1.5" />
                Reports & Analytics
              </Link>
            </Button>
          )}

          {hasPermission('suppliers.supplier.create') && (
            <Button size="sm" asChild>
              <Link to="/suppliers/new">
                <Plus className="h-4 w-4 mr-1.5" />
                Register Supplier
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Directory
            </CardTitle>
            <Truck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{total}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Registered vendors</p>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Vendors
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{activeCount}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Eligible for purchase orders</p>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Approval
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{pendingCount}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Awaiting manager onboarding signoff</p>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Compliance Risk
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">{nonCompliantCount}</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Expired or missing statutory documents</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by code, commercial name, legal name, or tax ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Status Filter */}
              <select
                className="h-9 px-3 rounded-md border border-input bg-transparent text-xs text-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="BLOCKED">Blocked</option>
              </select>

              {/* Category Filter */}
              <select
                className="h-9 px-3 rounded-md border border-input bg-transparent text-xs text-foreground shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {(search || status !== 'ALL' || categoryId !== 'ALL') && (
                <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 text-xs">
                  Reset
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-9"
                title="Refresh Table"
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


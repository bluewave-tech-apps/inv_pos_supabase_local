import React from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  AlertCircle,
  Download,
  FolderKanban,
  GitMerge,
  Plus,
  Search,
  ShieldAlert,
  Tags,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { exportCustomersCsvFn } from '../api/customer-advanced.api';
import { listCustomerGroupsFn } from '../api/customer-groups-tags.api';
import { listCustomersFn } from '../api/customers.api';
import { useCustomerUIStore } from '../stores/customer-ui.store';
import type {
  CustomerApprovalStatus,
  CustomerStatus,
  CustomerType,
} from '../types/customer.types';
import { CustomerTable } from './CustomerTable';

export function CustomerDirectoryPage() {
  const { t } = useTranslation('customers');
  const {
    search,
    customerType,
    status,
    approvalStatus,
    customerGroupId,
    page,
    pageSize,
    setSearch,
    setCustomerType,
    setStatus,
    setApprovalStatus,
    setCustomerGroupId,
    setPage,
    resetFilters,
  } = useCustomerUIStore();

  const { data: groups = [] } = useQuery({
    queryKey: ['customer-groups', 'directory-filter'],
    queryFn: () => listCustomerGroupsFn({ data: { onlyActive: false } }),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      'customers',
      'list',
      { search, customerType, status, approvalStatus, customerGroupId, page, pageSize },
    ],
    queryFn: () =>
      listCustomersFn({
        data: {
          search: search || undefined,
          customerType: customerType === 'ALL' ? undefined : customerType,
          status: status === 'ALL' ? undefined : status,
          approvalStatus: approvalStatus === 'ALL' ? undefined : approvalStatus,
          customerGroupId: customerGroupId === 'ALL' ? undefined : customerGroupId,
          page,
          pageSize,
        },
      }),
  });

  const exportMutation = useMutation({
    mutationFn: () =>
      exportCustomersCsvFn({
        data: {
          search: search || undefined,
          customerType: customerType === 'ALL' ? undefined : customerType,
          status: status === 'ALL' ? undefined : status,
          approvalStatus: approvalStatus === 'ALL' ? undefined : approvalStatus,
          customerGroupId: customerGroupId === 'ALL' ? undefined : customerGroupId,
        },
      }),
    onSuccess: (res) => {
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `customers-export-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t('messages.exportFailed', 'Failed to export customers'));
    },
  });

  const hasFilters = Boolean(
    search ||
      customerType !== 'ALL' ||
      status !== 'ALL' ||
      approvalStatus !== 'ALL' ||
      customerGroupId !== 'ALL'
  );

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('directory.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('directory.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PermissionGate permission="customers.groups.view">
            <Button variant="outline" size="sm" asChild>
              <Link to="/customers/groups">
                <FolderKanban className="me-1.5 h-4 w-4" />
                {t('nav.groups')}
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.tags.view">
            <Button variant="outline" size="sm" asChild>
              <Link to="/customers/tags">
                <Tags className="me-1.5 h-4 w-4" />
                {t('nav.tags')}
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.credit.view">
            <Button variant="outline" size="sm" asChild>
              <Link to="/customers/credit">
                <ShieldAlert className="me-1.5 h-4 w-4" />
                {t('nav.creditHolds')}
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.merge">
            <Button variant="outline" size="sm" asChild>
              <Link to="/customers/merge">
                <GitMerge className="me-1.5 h-4 w-4" />
                {t('nav.merge')}
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.import">
            <Button variant="outline" size="sm" asChild>
              <Link to="/customers/import-export">
                <Upload className="me-1.5 h-4 w-4" />
                {t('nav.importExport')}
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.export">
            <Button
              variant="outline"
              size="sm"
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
            >
              <Download className="me-1.5 h-4 w-4" />
              {t('actions.export')}
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.create">
            <Button size="sm" asChild>
              <Link to="/customers/create">
                <Plus className="me-1.5 h-4 w-4" />
                {t('actions.create')}
              </Link>
            </Button>
          </PermissionGate>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search
              className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              className="ps-8"
              aria-label={t('directory.searchPlaceholder', 'Search customers')}
              placeholder={t('directory.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Select
            value={customerType}
            onValueChange={(v) => setCustomerType(v as CustomerType | 'ALL')}
          >
            <SelectTrigger aria-label={t('fields.customerType', 'Customer type')}>
              <SelectValue placeholder={t('fields.customerType')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('filters.allTypes')}</SelectItem>
              <SelectItem value="INDIVIDUAL">{t('types.INDIVIDUAL')}</SelectItem>
              <SelectItem value="BUSINESS">{t('types.BUSINESS')}</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={status}
            onValueChange={(v) => setStatus(v as CustomerStatus | 'ALL')}
          >
            <SelectTrigger aria-label={t('fields.status', 'Customer status')}>
              <SelectValue placeholder={t('fields.status')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('filters.allStatuses')}</SelectItem>
              <SelectItem value="ACTIVE">{t('statuses.ACTIVE')}</SelectItem>
              <SelectItem value="INACTIVE">{t('statuses.INACTIVE')}</SelectItem>
              <SelectItem value="BLOCKED">{t('statuses.BLOCKED')}</SelectItem>
              <SelectItem value="MERGED">{t('statuses.MERGED')}</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={approvalStatus}
            onValueChange={(v) => setApprovalStatus(v as CustomerApprovalStatus | 'ALL')}
          >
            <SelectTrigger aria-label={t('fields.approvalStatus', 'Approval status')}>
              <SelectValue placeholder={t('fields.approvalStatus')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('filters.allApprovals')}</SelectItem>
              <SelectItem value="APPROVED">{t('approvals.APPROVED')}</SelectItem>
              <SelectItem value="PENDING">{t('approvals.PENDING')}</SelectItem>
              <SelectItem value="REJECTED">{t('approvals.REJECTED')}</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex gap-2">
            <Select
              value={customerGroupId}
              onValueChange={(v) => setCustomerGroupId(v)}
            >
              <SelectTrigger aria-label={t('fields.group', 'Customer group')}>
                <SelectValue placeholder={t('fields.group')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('filters.allGroups')}</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('actions.clearFilters', 'Clear filters')}
                title={t('actions.clearFilters')}
                onClick={resetFilters}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {isError ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-2 text-sm text-destructive" role="alert">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {error instanceof Error
                  ? error.message
                  : t('messages.loadFailed', 'Failed to load customers')}
              </span>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
              {t('common:actions.retry', 'Retry')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <CustomerTable
          items={data?.items ?? []}
          total={data?.total ?? 0}
          page={data?.page ?? page}
          pageSize={data?.pageSize ?? pageSize}
          totalPages={data?.totalPages ?? 1}
          isLoading={isLoading}
          onPageChange={(nextPage) => setPage(nextPage)}
        />
      )}
    </div>
  );
}

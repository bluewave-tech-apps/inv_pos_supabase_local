/**
 * Purchase Price Variance Report View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/reports/price-variance
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
import {
  ArrowLeft,
  DollarSign,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { getPriceVariancesServerFn } from '@/modules/purchasing/api/supplier-pricing.api';
import { PriceVarianceTable } from '@/modules/purchasing/components/reports/PriceVarianceTable';

export const Route = createFileRoute('/purchasing/reports/price-variance')({
  component: PriceVarianceReportPage,
});

function PriceVarianceReportPage() {
  const { t, i18n } = useTranslation('purchasing');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['price-variances-report', { page }],
    queryFn: () =>
      getPriceVariancesServerFn({
        data: {
          page,
          pageSize,
        },
      }),
  });

  const items = data?.items || [];
  const totalCount = data?.total || 0;
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  // Aggregate metrics
  const netVariance = items.reduce(
    (sum, item) => sum + (Number(item.varianceTotalAmount) || 0),
    0
  );
  const unfavorableItems = items.filter((item) => Number(item.varianceTotalAmount) > 0);
  const favorableItems = items.filter((item) => Number(item.varianceTotalAmount) < 0);

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/reports">
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <DollarSign className="h-6 w-6 text-primary" />
              {t('reports.ppvTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('reports.ppvSubtitle')}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-9 w-9"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground">
              {t('reports.ppvNetImpact')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold font-mono ${
                netVariance > 0 ? 'text-red-600' : netVariance < 0 ? 'text-emerald-600' : 'text-foreground'
              }`}
            >
              {netVariance > 0 ? '+' : ''}
              {formatLocaleNumber(netVariance, i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EGP
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t('reports.ppvNetImpactDesc')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-red-500" /> {t('reports.ppvUnfavorable')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-red-600">
              {t('reports.ppvLinesCount', { count: unfavorableItems.length })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t('reports.ppvUnfavorableDesc')}
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground flex items-center gap-1.5">
              <TrendingDown className="h-4 w-4 text-emerald-500" /> {t('reports.ppvFavorable')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-emerald-600">
              {t('reports.ppvLinesCount', { count: favorableItems.length })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t('reports.ppvFavorableDesc')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Variance Table */}
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-semibold tracking-tight">{t('reports.ppvRecordedEvents', { count: totalCount })}</h2>
        </div>

        <PriceVarianceTable items={items} isLoading={isLoading} />

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-muted-foreground">
              {t('common.pageOf', { page, totalPages })}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={page >= totalPages}
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


import React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getCustomerReportsSummaryFn } from '../api/customer-advanced.api';

export function CustomerReportsView() {
  const { t } = useTranslation('customers');
  const { data: report, isLoading } = useQuery({
    queryKey: ['customers', 'reports-summary'],
    queryFn: () => getCustomerReportsSummaryFn(),
  });

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/customers">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('reports.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('reports.subtitle')}</p>
        </div>
      </div>

      {isLoading || !report ? (
        <div className="text-sm text-muted-foreground">{t('common.loading')}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  {t('reports.totalCustomers')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">{report.totalCustomers}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  {t('statuses.ACTIVE')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">{report.activeCustomers}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  {t('approvals.PENDING')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">{report.pendingApprovals}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  {t('reports.creditEnabled')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold">{report.creditEnabledCount}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  {t('credit.creditHold')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-destructive">
                {report.creditHoldCount}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4" />
                  {t('reports.creditExposure')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('credit.totalLimit')}</span>
                  <span className="font-mono font-semibold">
                    {report.creditOverview.totalCreditLimit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('credit.outstanding')}</span>
                  <span className="font-mono font-semibold">
                    {report.creditOverview.totalOutstanding}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('credit.overdue')}</span>
                  <span className="font-mono font-semibold text-destructive">
                    {report.creditOverview.totalOverdue}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('reports.byGroup')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {report.byGroup.map((g) => (
                  <div key={g.groupId ?? 'unassigned'} className="flex justify-between">
                    <span>{g.groupName}</span>
                    <span className="font-mono">{g.customerCount}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('reports.bySource')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {report.bySource.map((s) => (
                  <div key={s.source} className="flex justify-between">
                    <span>{s.source}</span>
                    <span className="font-mono">{s.customerCount}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

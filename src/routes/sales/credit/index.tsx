import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import i18n from '@/lib/i18n';
import { formatLocaleCurrency } from '@/lib/i18n/format';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { listCreditDashboardServerFn } from '@/modules/sales/api/sales-credit.api';
import { CustomerCreditProfileCard } from '@/modules/sales/components/credit/CustomerCreditProfileCard';
import { CreditHoldBanner } from '@/modules/sales/components/credit/CreditHoldBanner';
import { CreditOverrideModal } from '@/modules/sales/components/credit/CreditOverrideModal';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
import { ShieldAlert, Search } from 'lucide-react';

export const Route = createFileRoute('/sales/credit/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.creditTitle'),
      description: i18n.t('sales:seo.creditDesc'),
    }),
  }),
  component: SalesCreditManagementRoute,
});

function SalesCreditManagementRoute() {
  return (
    <ScreenGuard screenKey="sales.credit.management">
      <SalesCreditManagementPage />
    </ScreenGuard>
  );
}

function SalesCreditManagementPage() {
  const { t, i18n: i18nInstance } = useTranslation('sales');
  const [search, setSearch] = useState('');
  const [overrideTarget, setOverrideTarget] = useState<{
    salesOrderId: string;
    orderNumber?: string;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['sales-credit-dashboard'],
    queryFn: () => listCreditDashboardServerFn(),
  });

  const profiles = (data?.profiles || []).filter(
    (p) =>
      !search ||
      p.customerName.toLowerCase().includes(search.toLowerCase()) ||
      p.customerCode.toLowerCase().includes(search.toLowerCase())
  );

  const activeHolds = data?.activeHolds || [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-primary" />
            {t('credit.pageTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('credit.pageSubtitle')}
          </p>
        </div>
        <Link to="/sales/orders">
          <Button variant="outline">{t('credit.backToOrders')}</Button>
        </Link>
      </div>

      {activeHolds.length > 0 && (
        <Card className="border-rose-200">
          <CardHeader className="pb-3 border-b bg-rose-50/40">
            <CardTitle className="text-base text-rose-900">
              {t('credit.activeHoldsQueue', { count: activeHolds.length })}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {activeHolds.map((hold) => (
              <div key={hold.id} className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {hold.customerName}
                    {hold.orderNumber
                      ? ` • ${t('credit.orderSuffix', { orderNumber: hold.orderNumber })}`
                      : ''}
                  </span>
                  <Badge variant="outline">
                    {translateSalesEnum(t, 'creditHoldType', hold.holdType)}
                  </Badge>
                </div>
                <CreditHoldBanner
                  reason={t('credit.holdExposureReason', {
                    exposure: formatLocaleCurrency(
                      hold.outstandingBalance,
                      'EGP',
                      i18nInstance.language
                    ),
                    limit: formatLocaleCurrency(hold.creditLimit, 'EGP', i18nInstance.language),
                    days: hold.overdueDays,
                  })}
                  onOverrideClick={
                    hold.salesOrderId
                      ? () =>
                          setOverrideTarget({
                            salesOrderId: hold.salesOrderId!,
                            orderNumber: hold.orderNumber ?? undefined,
                          })
                      : undefined
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder={t('credit.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ps-9"
        />
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground py-8 text-center">
          {t('credit.loadingProfiles')}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {profiles.map((profile) => (
            <CustomerCreditProfileCard key={profile.customerId} profile={profile} />
          ))}
        </div>
      )}

      {overrideTarget && (
        <CreditOverrideModal
          open={Boolean(overrideTarget)}
          onOpenChange={(open) => {
            if (!open) setOverrideTarget(null);
          }}
          salesOrderId={overrideTarget.salesOrderId}
          orderNumber={overrideTarget.orderNumber}
        />
      )}
    </div>
  );
}

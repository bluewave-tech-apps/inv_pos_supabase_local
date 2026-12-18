import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { PermissionGate, AccessDeniedNotice } from '@/modules/rbac/components/PermissionGate';
import { getSalesInvoiceDetailServerFn } from '@/modules/sales/api/sales-invoices.api';
import { InvoiceDetailView } from '@/modules/sales/components/invoices/InvoiceDetailView';

export const Route = createFileRoute('/sales/invoices/$invoiceId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.invoiceDetailTitle'),
      description: i18n.t('sales:seo.invoiceDetailDesc'),
    }),
  }),
  component: SalesInvoiceDetailRoute,
});

function SalesInvoiceDetailRoute() {
  return (
    <PermissionGate
      anyOf={['sales.invoices.view', 'sales.invoices.view_all', 'sales.invoice.view']}
      fallback={<AccessDeniedNotice screenKey="sales.invoices.detail" />}
    >
      <SalesInvoiceDetailPage />
    </PermissionGate>
  );
}

function SalesInvoiceDetailPage() {
  const { t } = useTranslation('sales');
  const { invoiceId } = Route.useParams();

  const { data: invoice, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['sales-invoice', invoiceId],
    queryFn: () => getSalesInvoiceDetailServerFn({ data: { invoiceId } }),
  });

  if (isLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {t('invoices.detailPage.loading')}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-destructive" role="alert">
          {error instanceof Error ? error.message : t('common.loadFailed', 'Failed to load invoice')}
        </p>
        <div className="flex justify-center gap-2">
          <Button type="button" variant="outline" onClick={() => refetch()}>
            {t('common.refresh', 'Retry')}
          </Button>
          <Button asChild variant="outline">
            <Link to="/sales/invoices">{t('invoices.detailPage.backToInvoices')}</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-muted-foreground">{t('invoices.detailPage.notFound')}</p>
        <Button asChild variant="outline">
          <Link to="/sales/invoices">{t('invoices.detailPage.backToInvoices')}</Link>
        </Button>
      </div>
    );
  }

  return <InvoiceDetailView invoice={invoice} />;
}

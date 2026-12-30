import { createFileRoute } from '@tanstack/react-router';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { PermissionGate, AccessDeniedNotice } from '@/modules/rbac/components/PermissionGate';
import { InvoicesListView } from '@/modules/sales/components/invoices/InvoicesListView';

export const Route = createFileRoute('/sales/invoices/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.invoicesTitle'),
      description: i18n.t('sales:seo.invoicesDesc'),
    }),
  }),
  component: SalesInvoicesPage,
});

function SalesInvoicesPage() {
  return (
    <PermissionGate
      anyOf={['sales.invoices.view', 'sales.invoices.view_all', 'sales.invoice.view']}
      fallback={<AccessDeniedNotice screenKey="sales.invoices.list" />}
    >
      <InvoicesListView />
    </PermissionGate>
  );
}

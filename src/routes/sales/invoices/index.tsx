import { createFileRoute } from '@tanstack/react-router';
import { PermissionGate, AccessDeniedNotice } from '@/modules/rbac/components/PermissionGate';
import { InvoicesListView } from '@/modules/sales/components/invoices/InvoicesListView';

export const Route = createFileRoute('/sales/invoices/')({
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

import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { PermissionGate, AccessDeniedNotice } from '@/modules/rbac/components/PermissionGate';
import { getSalesInvoiceDetailServerFn } from '@/modules/sales/api/sales-invoices.api';
import { InvoiceDetailView } from '@/modules/sales/components/invoices/InvoiceDetailView';

export const Route = createFileRoute('/sales/invoices/$invoiceId')({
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
  const { invoiceId } = Route.useParams();

  const { data: invoice, isLoading } = useQuery({
    queryKey: ['sales-invoice', invoiceId],
    queryFn: () => getSalesInvoiceDetailServerFn({ data: { invoiceId } }),
  });

  if (isLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Loading invoice details...
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-muted-foreground">Invoice not found.</p>
        <Link to="/sales/invoices">
          <Button variant="outline">Back to Invoices</Button>
        </Link>
      </div>
    );
  }

  return <InvoiceDetailView invoice={invoice} />;
}

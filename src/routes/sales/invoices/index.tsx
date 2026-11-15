import { createFileRoute } from '@tanstack/react-router';
import { InvoicesListView } from '@/modules/sales/components/invoices/InvoicesListView';

export const Route = createFileRoute('/sales/invoices/')({
  component: SalesInvoicesPage,
});

function SalesInvoicesPage() {
  return <InvoicesListView />;
}

import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CustomerReportsView } from '@/modules/customers/components/CustomerReportsView';

export const Route = createFileRoute('/customers/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customer Reports & Analytics',
      description: 'Customer segmentation, acquisition trends, and credit exposure analytics.',
    }),
  }),
  component: CustomerReportsRoute,
});

function CustomerReportsRoute() {
  return (
    <ScreenGuard screenKey="customers.reports">
      <CustomerReportsView />
    </ScreenGuard>
  );
}

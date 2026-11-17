import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CustomerDetailsView } from '@/modules/customers/components/CustomerDetailsView';

export const Route = createFileRoute('/customers/$customerId/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customer Profile',
      description: 'Customer 360 profile including addresses, contacts, credit, notes, and timeline.',
    }),
  }),
  component: CustomerDetailRoute,
});

function CustomerDetailRoute() {
  const { customerId } = Route.useParams();
  return (
    <ScreenGuard screenKey="customers.detail">
      <CustomerDetailsView customerId={customerId} />
    </ScreenGuard>
  );
}

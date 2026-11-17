import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CustomerDirectoryPage } from '@/modules/customers/components/CustomerDirectoryPage';

export const Route = createFileRoute('/customers/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customers',
      description: 'Searchable company-wide directory of Individual and Business customers.',
    }),
  }),
  component: CustomersDirectoryRoute,
});

function CustomersDirectoryRoute() {
  return (
    <ScreenGuard screenKey="customers.directory">
      <CustomerDirectoryPage />
    </ScreenGuard>
  );
}

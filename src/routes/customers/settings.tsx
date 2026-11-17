import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CustomerSettingsView } from '@/modules/customers/components/CustomerSettingsView';

export const Route = createFileRoute('/customers/settings')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customer Governance Settings',
      description: 'Configure customer duplicate policies, approval workflows, and credit rules.',
    }),
  }),
  component: CustomerSettingsRoute,
});

function CustomerSettingsRoute() {
  return (
    <ScreenGuard screenKey="customers.settings">
      <CustomerSettingsView />
    </ScreenGuard>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CustomerMergeWizard } from '@/modules/customers/components/CustomerMergeWizard';

export const Route = createFileRoute('/customers/merge')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Merge Duplicate Customers',
      description: 'Safely consolidate duplicate customer records while preserving transactional history.',
    }),
  }),
  component: CustomerMergeRoute,
});

function CustomerMergeRoute() {
  return (
    <ScreenGuard screenKey="customers.merge">
      <CustomerMergeWizard />
    </ScreenGuard>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { GroupsManagementView } from '@/modules/customers/components/GroupsManagementView';

export const Route = createFileRoute('/customers/groups/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customer Groups',
      description: 'Manage customer segments, default price lists, and group credit defaults.',
    }),
  }),
  component: CustomerGroupsRoute,
});

function CustomerGroupsRoute() {
  return (
    <ScreenGuard screenKey="customers.groups">
      <GroupsManagementView />
    </ScreenGuard>
  );
}

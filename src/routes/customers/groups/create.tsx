import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { GroupsManagementView } from '@/modules/customers/components/GroupsManagementView';

export const Route = createFileRoute('/customers/groups/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Create Customer Group',
      description: 'Create a new customer group with default pricing and credit policy.',
    }),
  }),
  component: CreateCustomerGroupRoute,
});

function CreateCustomerGroupRoute() {
  return (
    <ScreenGuard screenKey="customers.groups.create">
      <GroupsManagementView />
    </ScreenGuard>
  );
}

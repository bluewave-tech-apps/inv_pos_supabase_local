import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { GroupDetailsView } from '@/modules/customers/components/GroupDetailsView';

export const Route = createFileRoute('/customers/groups/$groupId')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customer Group Details',
      description: 'Inspect and configure customer group defaults and assigned customers.',
    }),
  }),
  component: CustomerGroupDetailRoute,
});

function CustomerGroupDetailRoute() {
  const { groupId } = Route.useParams();
  return (
    <ScreenGuard screenKey="customers.groups.detail">
      <GroupDetailsView groupId={groupId} />
    </ScreenGuard>
  );
}

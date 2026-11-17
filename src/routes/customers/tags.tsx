import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { TagsManagementView } from '@/modules/customers/components/TagsManagementView';

export const Route = createFileRoute('/customers/tags')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Customer Tags',
      description: 'Manage campaign and promotion eligibility tags for customers.',
    }),
  }),
  component: CustomerTagsRoute,
});

function CustomerTagsRoute() {
  return (
    <ScreenGuard screenKey="customers.tags">
      <TagsManagementView />
    </ScreenGuard>
  );
}

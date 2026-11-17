import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CustomerImportExportView } from '@/modules/customers/components/CustomerImportExportView';

export const Route = createFileRoute('/customers/import-export')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Import & Export Customers',
      description: 'Bulk CSV customer import with duplicate checks and formula-safe CSV export.',
    }),
  }),
  component: CustomerImportExportRoute,
});

function CustomerImportExportRoute() {
  return (
    <ScreenGuard screenKey="customers.import_export">
      <CustomerImportExportView />
    </ScreenGuard>
  );
}

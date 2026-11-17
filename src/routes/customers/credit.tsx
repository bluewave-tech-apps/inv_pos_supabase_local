import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CreditHoldsPageView } from '@/modules/customers/components/CreditHoldsPageView';

export const Route = createFileRoute('/customers/credit')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Credit Holds & Profiles',
      description: 'Review active customer credit holds and release accounts after settlement.',
    }),
  }),
  component: CustomerCreditRoute,
});

function CustomerCreditRoute() {
  return (
    <ScreenGuard screenKey="customers.credit">
      <CreditHoldsPageView />
    </ScreenGuard>
  );
}

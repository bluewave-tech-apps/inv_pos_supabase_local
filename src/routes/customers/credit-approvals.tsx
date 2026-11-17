import { createFileRoute } from '@tanstack/react-router';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { CreditApprovalQueueView } from '@/modules/customers/components/CreditApprovalQueueView';

export const Route = createFileRoute('/customers/credit-approvals')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Credit Limit Approvals',
      description: 'Maker-Checker approval queue for customer credit limit increases.',
    }),
  }),
  component: CustomerCreditApprovalsRoute,
});

function CustomerCreditApprovalsRoute() {
  return (
    <ScreenGuard screenKey="customers.credit_approvals">
      <CreditApprovalQueueView />
    </ScreenGuard>
  );
}

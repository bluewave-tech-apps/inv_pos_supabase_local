import { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { createCustomerFn } from '@/modules/customers/api/customers.api';
import { CustomerForm } from '@/modules/customers/components/CustomerForm';

export const Route = createFileRoute('/customers/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Create Customer',
      description: 'Create a new Individual or Business customer profile.',
    }),
  }),
  component: CreateCustomerRoute,
});

function CreateCustomerRoute() {
  const { t } = useTranslation('customers');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setIsSubmitting(true);
    try {
      const created = await createCustomerFn({ data: payload });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      navigate({ to: '/customers/$customerId', params: { customerId: created.id } });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenGuard screenKey="customers.create">
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('actions.create')}</h1>
          <p className="text-sm text-muted-foreground">{t('form.createSubtitle')}</p>
        </div>
        <CustomerForm
          mode="create"
          onSubmitPayload={handleSubmit}
          onCancel={() => navigate({ to: '/customers' })}
          isSubmitting={isSubmitting}
        />
      </div>
    </ScreenGuard>
  );
}

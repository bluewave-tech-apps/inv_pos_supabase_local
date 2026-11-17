import { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { getCustomerFn, updateCustomerFn } from '@/modules/customers/api/customers.api';
import { CustomerForm } from '@/modules/customers/components/CustomerForm';

export const Route = createFileRoute('/customers/$customerId/edit')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Edit Customer',
      description: 'Update customer profile details, group, and classification.',
    }),
  }),
  component: EditCustomerRoute,
});

function EditCustomerRoute() {
  const { customerId } = Route.useParams();
  const { t } = useTranslation('customers');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: customer, isLoading } = useQuery({
    queryKey: ['customers', 'detail', customerId],
    queryFn: () => getCustomerFn({ data: { customerId } }),
  });

  const handleSubmit = async (payload: Record<string, unknown>) => {
    setIsSubmitting(true);
    try {
      await updateCustomerFn({ data: { customerId, payload } });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      navigate({ to: '/customers/$customerId', params: { customerId } });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenGuard screenKey="customers.edit">
      <div className="space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('actions.edit')}</h1>
          <p className="text-sm text-muted-foreground">
            {customer ? `${customer.customerCode} — ${customer.displayName}` : t('common.loading')}
          </p>
        </div>
        {isLoading || !customer ? (
          <div className="text-sm text-muted-foreground">{t('common.loading')}</div>
        ) : (
          <CustomerForm
            mode="edit"
            initialCustomer={customer}
            onSubmitPayload={handleSubmit}
            onCancel={() => navigate({ to: '/customers/$customerId', params: { customerId } })}
            isSubmitting={isSubmitting}
          />
        )}
      </div>
    </ScreenGuard>
  );
}

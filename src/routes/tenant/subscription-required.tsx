import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/subscription-required')({
  component: SubscriptionRequiredPage,
})

function SubscriptionRequiredPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="subscription_required"
      badgeText={t('statusPages.subscriptionRequired.badge')}
      title={t('statusPages.subscriptionRequired.title')}
      description={t('statusPages.subscriptionRequired.description')}
      showBillingAction
    />
  )
}

import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/subscription-expired')({
  component: SubscriptionExpiredPage,
})

function SubscriptionExpiredPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="subscription_expired"
      badgeText={t('statusPages.subscriptionExpired.badge')}
      title={t('statusPages.subscriptionExpired.title')}
      description={t('statusPages.subscriptionExpired.description')}
      showSubscriptionDetails
      showBillingAction
    />
  )
}

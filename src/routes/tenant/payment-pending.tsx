import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/payment-pending')({
  component: PaymentPendingPage,
})

function PaymentPendingPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="payment_pending"
      badgeText={t('statusPages.paymentPending.badge')}
      title={t('statusPages.paymentPending.title')}
      description={t('statusPages.paymentPending.description')}
      showSubscriptionDetails
      showBillingAction
    />
  )
}

import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/suspended')({
  component: TenantSuspendedPage,
})

function TenantSuspendedPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="suspended"
      badgeText={t('statusPages.suspended.badge')}
      title={t('statusPages.suspended.title')}
      description={t('statusPages.suspended.description')}
      showReason
      showBillingAction
    />
  )
}

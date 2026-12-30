import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/inactive')({
  component: TenantInactivePage,
})

function TenantInactivePage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="inactive"
      badgeText={t('statusPages.inactive.badge')}
      title={t('statusPages.inactive.title')}
      description={t('statusPages.inactive.description')}
      showReason
    />
  )
}

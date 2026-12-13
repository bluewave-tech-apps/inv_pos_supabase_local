import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/system-error')({
  component: SystemErrorPage,
})

function SystemErrorPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="system_error"
      badgeText={t('statusPages.systemError.badge')}
      title={t('statusPages.systemError.title')}
      description={t('statusPages.systemError.description')}
    />
  )
}

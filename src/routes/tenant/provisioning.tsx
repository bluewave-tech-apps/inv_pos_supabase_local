import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/provisioning')({
  component: TenantProvisioningPage,
})

function TenantProvisioningPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="provisioning"
      badgeText={t('statusPages.provisioning.badge')}
      title={t('statusPages.provisioning.title')}
      description={t('statusPages.provisioning.description')}
    />
  )
}

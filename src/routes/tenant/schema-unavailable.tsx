import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/schema-unavailable')({
  component: TenantSchemaUnavailablePage,
})

function TenantSchemaUnavailablePage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="schema_unavailable"
      badgeText={t('statusPages.schemaUnavailable.badge')}
      title={t('statusPages.schemaUnavailable.title')}
      description={t('statusPages.schemaUnavailable.description')}
    />
  )
}

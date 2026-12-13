import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TenantStatusPageShell } from '@/modules/tenant-context/components/TenantStatusPageShell'

export const Route = createFileRoute('/tenant/pending-approval')({
  component: PendingApprovalPage,
})

function PendingApprovalPage() {
  const { t } = useTranslation('tenant')
  return (
    <TenantStatusPageShell
      variant="pending_approval"
      badgeText={t('statusPages.pendingApproval.badge')}
      title={t('statusPages.pendingApproval.title')}
      description={t('statusPages.pendingApproval.description')}
      showReason
    />
  )
}

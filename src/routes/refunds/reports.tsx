import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundReportsPage } from '@/modules/refunds/components/pages/RefundReportsPage'

export const Route = createFileRoute('/refunds/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.reportsTitle', 'Refund Reports & Export'),
      description: i18n.t(
        'refunds:seo.reportsDesc',
        'Scoped operational and financial refund reports reconciled to settled payment transactions with CSV export.',
      ),
    }),
  }),
  component: RefundReportsRouteComponent,
})

function RefundReportsRouteComponent() {
  return <RefundReportsPage />
}

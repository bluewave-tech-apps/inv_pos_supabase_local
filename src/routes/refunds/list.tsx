import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundRequestsListPage } from '@/modules/refunds/components/pages/RefundRequestsListPage'

export const Route = createFileRoute('/refunds/list')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.listTitle', 'Refund Requests'),
      description: i18n.t(
        'refunds:seo.listDesc',
        'Manage, filter, submit, and approve customer refund requests across branches.',
      ),
    }),
  }),
  component: RefundListRouteComponent,
})

function RefundListRouteComponent() {
  return <RefundRequestsListPage />
}

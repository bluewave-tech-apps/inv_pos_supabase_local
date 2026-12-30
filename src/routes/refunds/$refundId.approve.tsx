import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundApprovalPage } from '@/modules/refunds/components/pages/RefundApprovalPage'

export const Route = createFileRoute('/refunds/$refundId/approve')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.approveTitle', 'Review & Approve Refund'),
      description: i18n.t(
        'refunds:seo.approveDesc',
        'Review policy evaluation and record supervisor approval or rejection for a refund request.',
      ),
    }),
  }),
  component: RefundApprovalRouteComponent,
})

function RefundApprovalRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundApprovalPage refundId={refundId} />
}

import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundApprovalPage } from '@/modules/refunds/components/pages/RefundApprovalPage'

export const Route = createFileRoute('/refunds/$refundId/approve')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Review & Approve Refund',
      description: 'Review policy evaluation and record supervisor approval or rejection for a refund request.',
    }),
  }),
  component: RefundApprovalRouteComponent,
})

function RefundApprovalRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundApprovalPage refundId={refundId} />
}

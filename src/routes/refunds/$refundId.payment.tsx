import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundPaymentPage } from '@/modules/refunds/components/pages/RefundPaymentPage'

export const Route = createFileRoute('/refunds/$refundId/payment')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Refund Payment & Reconciliation',
      description:
        'Execute split refund payments, retry failed gateway attempts, and reconcile financial settlements.',
    }),
  }),
  component: RefundPaymentRouteComponent,
})

function RefundPaymentRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundPaymentPage refundId={refundId} />
}

import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundDetailsPage } from '@/modules/refunds/components/pages/RefundDetailsPage'

export const Route = createFileRoute('/refunds/$refundId')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Refund Details',
      description: 'Inspect refund items, calculation breakdown, approval levels, and status history.',
    }),
  }),
  component: RefundDetailsRouteComponent,
})

function RefundDetailsRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundDetailsPage refundId={refundId} />
}

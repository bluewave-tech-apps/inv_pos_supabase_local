import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundInspectionPage } from '@/modules/refunds/components/pages/RefundInspectionPage'

export const Route = createFileRoute('/refunds/$refundId/inspect')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Return Receiving & Inspection',
      description:
        'Receive returned goods, run quality inspections, and allocate split inventory dispositions.',
    }),
  }),
  component: RefundInspectionRouteComponent,
})

function RefundInspectionRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundInspectionPage refundId={refundId} />
}

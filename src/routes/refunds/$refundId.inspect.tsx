import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundInspectionPage } from '@/modules/refunds/components/pages/RefundInspectionPage'

export const Route = createFileRoute('/refunds/$refundId/inspect')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.inspectTitle', 'Return Receiving & Inspection'),
      description: i18n.t(
        'refunds:seo.inspectDesc',
        'Receive returned goods, run quality inspections, and allocate split inventory dispositions.',
      ),
    }),
  }),
  component: RefundInspectionRouteComponent,
})

function RefundInspectionRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundInspectionPage refundId={refundId} />
}

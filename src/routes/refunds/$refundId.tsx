import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundDetailsPage } from '@/modules/refunds/components/pages/RefundDetailsPage'

export const Route = createFileRoute('/refunds/$refundId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.detailsTitle', 'Refund Details'),
      description: i18n.t(
        'refunds:seo.detailsDesc',
        'Inspect refund items, calculation breakdown, approval levels, and status history.',
      ),
    }),
  }),
  component: RefundDetailsRouteComponent,
})

function RefundDetailsRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundDetailsPage refundId={refundId} />
}

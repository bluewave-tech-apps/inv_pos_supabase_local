import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundPaymentPage } from '@/modules/refunds/components/pages/RefundPaymentPage'

export const Route = createFileRoute('/refunds/$refundId/payment')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.paymentTitle', 'Refund Payment & Reconciliation'),
      description: i18n.t(
        'refunds:seo.paymentDesc',
        'Execute split refund payments, retry failed gateway attempts, and reconcile financial settlements.',
      ),
    }),
  }),
  component: RefundPaymentRouteComponent,
})

function RefundPaymentRouteComponent() {
  const { refundId } = Route.useParams()
  return <RefundPaymentPage refundId={refundId} />
}

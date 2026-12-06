import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { CreateRefundPage } from '@/modules/refunds/components/pages/CreateRefundPage'

export const Route = createFileRoute('/refunds/new')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.newTitle', 'New Refund Request'),
      description: i18n.t(
        'refunds:seo.newDesc',
        'Create a customer refund request with live policy validation and calculation preview.',
      ),
    }),
  }),
  component: CreateRefundRouteComponent,
})

function CreateRefundRouteComponent() {
  return <CreateRefundPage />
}

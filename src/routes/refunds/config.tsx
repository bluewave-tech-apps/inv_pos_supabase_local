import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundConfigPage } from '@/modules/refunds/components/pages/RefundConfigPage'

export const Route = createFileRoute('/refunds/config')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Refund Policies & Configuration',
      description:
        'Configure bilingual refund reasons, return windows, multi-level approval limits, and payment method policies.',
    }),
  }),
  component: RefundConfigRouteComponent,
})

function RefundConfigRouteComponent() {
  return <RefundConfigPage />
}

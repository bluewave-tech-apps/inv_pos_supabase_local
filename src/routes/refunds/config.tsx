import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundConfigPage } from '@/modules/refunds/components/pages/RefundConfigPage'

export const Route = createFileRoute('/refunds/config')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.configTitle', 'Refund Policies & Configuration'),
      description: i18n.t(
        'refunds:seo.configDesc',
        'Configure bilingual refund reasons, return windows, multi-level approval limits, and payment method policies.',
      ),
    }),
  }),
  component: RefundConfigRouteComponent,
})

function RefundConfigRouteComponent() {
  return <RefundConfigPage />
}

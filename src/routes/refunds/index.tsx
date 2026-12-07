import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundDashboardPage } from '@/modules/refunds/components/pages/RefundDashboardPage'

export const Route = createFileRoute('/refunds/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('refunds:seo.dashboardTitle', 'Refunds Dashboard'),
      description: i18n.t(
        'refunds:seo.dashboardDesc',
        'Operational and financial refund analytics, pending approvals, inspection backlog, and refund rate KPIs.',
      ),
    }),
  }),
  component: RefundDashboardRouteComponent,
})

function RefundDashboardRouteComponent() {
  return <RefundDashboardPage />
}

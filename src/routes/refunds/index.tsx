import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundDashboardPage } from '@/modules/refunds/components/pages/RefundDashboardPage'

export const Route = createFileRoute('/refunds/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Refunds Dashboard',
      description:
        'Operational and financial refund analytics, pending approvals, inspection backlog, and refund rate KPIs.',
    }),
  }),
  component: RefundDashboardRouteComponent,
})

function RefundDashboardRouteComponent() {
  return <RefundDashboardPage />
}

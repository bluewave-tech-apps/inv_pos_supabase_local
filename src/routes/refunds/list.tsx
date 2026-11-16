import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundRequestsListPage } from '@/modules/refunds/components/pages/RefundRequestsListPage'

export const Route = createFileRoute('/refunds/list')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Refund Requests',
      description: 'Manage, filter, submit, and approve customer refund requests across branches.',
    }),
  }),
  component: RefundListRouteComponent,
})

function RefundListRouteComponent() {
  return <RefundRequestsListPage />
}

import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { RefundReportsPage } from '@/modules/refunds/components/pages/RefundReportsPage'

export const Route = createFileRoute('/refunds/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Refund Reports & Export',
      description:
        'Scoped operational and financial refund reports reconciled to settled payment transactions with CSV export.',
    }),
  }),
  component: RefundReportsRouteComponent,
})

function RefundReportsRouteComponent() {
  return <RefundReportsPage />
}

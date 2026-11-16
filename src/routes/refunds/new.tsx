import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { CreateRefundPage } from '@/modules/refunds/components/pages/CreateRefundPage'

export const Route = createFileRoute('/refunds/new')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'New Refund Request',
      description: 'Create a customer refund request with live policy validation and calculation preview.',
    }),
  }),
  component: CreateRefundRouteComponent,
})

function CreateRefundRouteComponent() {
  return <CreateRefundPage />
}

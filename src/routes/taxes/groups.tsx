import { createFileRoute } from '@tanstack/react-router'
import { TaxGroupsPage } from '@/modules/taxes/components/pages/TaxGroupsPage'

export const Route = createFileRoute('/taxes/groups')({
  component: TaxGroupsPage,
})

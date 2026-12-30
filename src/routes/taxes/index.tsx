import { createFileRoute } from '@tanstack/react-router'
import { TaxListPage } from '@/modules/taxes/components/pages/TaxListPage'

export const Route = createFileRoute('/taxes/')({
  component: TaxListPage,
})

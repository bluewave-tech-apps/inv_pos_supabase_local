import { createFileRoute } from '@tanstack/react-router'
import { TaxRateHistoryPage } from '@/modules/taxes/components/pages/TaxRateHistoryPage'

export const Route = createFileRoute('/taxes/rates')({
  component: TaxRateHistoryPage,
})

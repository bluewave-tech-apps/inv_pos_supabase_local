import { createFileRoute } from '@tanstack/react-router'
import { TaxFormPage } from '@/modules/taxes/components/pages/TaxFormPage'

export const Route = createFileRoute('/taxes/new')({
  component: () => <TaxFormPage />,
})

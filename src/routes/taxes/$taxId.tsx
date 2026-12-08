import { createFileRoute } from '@tanstack/react-router'
import { TaxFormPage } from '@/modules/taxes/components/pages/TaxFormPage'

export const Route = createFileRoute('/taxes/$taxId')({
  component: function EditTaxRoute() {
    const { taxId } = Route.useParams()
    return <TaxFormPage taxId={taxId} />
  },
})

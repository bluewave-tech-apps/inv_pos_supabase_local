import { createFileRoute } from '@tanstack/react-router'
import { TaxSettingsPage } from '@/modules/taxes/components/pages/TaxSettingsPage'

export const Route = createFileRoute('/taxes/settings')({
  component: TaxSettingsPage,
})

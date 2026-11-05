import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ArrowLeft, Plus, Building2, Phone, Mail } from 'lucide-react'

export const Route = createFileRoute('/inventory/suppliers')({
  component: SuppliersPage,
})

const starterSuppliers = [
  {
    id: 'sup-1',
    name: 'Atlas Coffee Importers Ltd',
    category: 'Coffee Beans & Roasts',
    contact: 'Sarah Jenkins',
    email: 'orders@atlascoffee.io',
    phone: '+1 (555) 234-5678',
    status: 'ACTIVE',
  },
  {
    id: 'sup-2',
    name: 'Oatland Dairy Alternatives',
    category: 'Milks & Creams',
    contact: 'Marco Rossi',
    email: 'supply@oatland.com',
    phone: '+1 (555) 987-6543',
    status: 'ACTIVE',
  },
]

function SuppliersPage() {
  const { t } = useTranslation()

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/inventory"
            className="flex h-7 w-7 items-center justify-center rounded border border-[#222d42] bg-[#111622] text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              {t('inventory.suppliersPage.title')}
            </h1>
            <p className="text-xs text-slate-400">
              {t('inventory.suppliersPage.subtitle')}
            </p>
          </div>
        </div>

        <Button className="flex items-center gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          {t('inventory.suppliersPage.newSupplier')}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {starterSuppliers.map((sup) => (
          <Card key={sup.id}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-amber-400" />
                <CardTitle className="text-sm">{sup.name}</CardTitle>
              </div>
              <AirtableBadge variant="emerald" dot={true}>
                {sup.status}
              </AirtableBadge>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-slate-400">
              <p>{t('inventory.suppliersPage.category')} <span className="text-slate-200">{sup.category}</span></p>
              <div className="flex items-center gap-2 text-slate-300">
                <Mail className="h-3.5 w-3.5 text-slate-500" />
                {sup.email}
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <Phone className="h-3.5 w-3.5 text-slate-500" />
                {sup.phone}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

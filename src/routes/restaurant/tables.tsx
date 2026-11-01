import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent } from '@/components/ui/card'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ArrowLeft, Users } from 'lucide-react'

export const Route = createFileRoute('/restaurant/tables')({
  component: RestaurantTablesPage,
})

const starterTables = [
  { id: '1', tableNumber: 'T-01', capacity: 2, status: 'AVAILABLE', zone: 'Patio', variant: 'emerald' as const },
  { id: '2', tableNumber: 'T-02', capacity: 4, status: 'OCCUPIED', zone: 'Main Dining', variant: 'rose' as const },
  { id: '3', tableNumber: 'T-03', capacity: 4, status: 'RESERVED', zone: 'Main Dining', variant: 'purple' as const },
  { id: '4', tableNumber: 'T-04', capacity: 6, status: 'OCCUPIED', zone: 'Window Section', variant: 'rose' as const },
  { id: '5', tableNumber: 'T-05', capacity: 2, status: 'CLEANING', zone: 'Window Section', variant: 'amber' as const },
  { id: '6', tableNumber: 'T-06', capacity: 8, status: 'AVAILABLE', zone: 'Private Booth', variant: 'emerald' as const },
]

function RestaurantTablesPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/restaurant/pos"
            className="flex h-7 w-7 items-center justify-center rounded border border-[#222d42] bg-[#111622] text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Dining Floor Plan &amp; Tables
            </h1>
            <p className="text-xs text-slate-400">
              Live table occupancy states, seating capacity, and section zoning.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
        {starterTables.map((t) => (
          <Card
            key={t.id}
            className="cursor-pointer transition-all hover:border-amber-400/50 hover:bg-[#161d2c]"
          >
            <CardContent className="p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-white">
                  {t.tableNumber}
                </span>
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Users className="h-3 w-3" />
                  <span>{t.capacity}</span>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">{t.zone}</div>
              <div>
                <AirtableBadge variant={t.variant} dot={true}>
                  {t.status}
                </AirtableBadge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

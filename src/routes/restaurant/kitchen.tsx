import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ArrowLeft, Clock, CheckCircle2 } from 'lucide-react'

export const Route = createFileRoute('/restaurant/kitchen')({
  component: KitchenDisplayPage,
})

const starterKitchenTickets = [
  {
    id: 'TKT-902',
    table: 'Table #02',
    elapsed: '4m ago',
    status: 'PREPARING',
    variant: 'amber' as const,
    items: [
      { name: '2x Truffle Mushroom Burger', notes: 'No pickles on 1' },
      { name: '1x Hand-Cut Sea Salt Fries', notes: 'Extra crispy' },
    ],
  },
  {
    id: 'TKT-903',
    table: 'Table #04',
    elapsed: '1m ago',
    status: 'PENDING',
    variant: 'purple' as const,
    items: [
      { name: '2x Double Espresso', notes: 'Takeout cups' },
      { name: '1x Artisan Sourdough Toast', notes: 'Butter on side' },
    ],
  },
]

function KitchenDisplayPage() {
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
              Kitchen Display System (KDS)
            </h1>
            <p className="text-xs text-slate-400">
              Live line tickets fed via Supabase Realtime broadcast channels.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {starterKitchenTickets.map((ticket) => (
          <Card key={ticket.id} className="border-[#222d42]">
            <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-[#222d42]">
              <div>
                <CardTitle className="text-sm font-bold text-white">
                  {ticket.table}
                </CardTitle>
                <span className="font-mono text-xs text-amber-400">
                  {ticket.id}
                </span>
              </div>
              <div className="flex flex-col items-end gap-1">
                <AirtableBadge variant={ticket.variant} dot={true}>
                  {ticket.status}
                </AirtableBadge>
                <span className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
                  <Clock className="h-3 w-3" />
                  {ticket.elapsed}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-3">
              <div className="space-y-2">
                {ticket.items.map((item, idx) => (
                  <div key={idx} className="text-xs">
                    <div className="font-semibold text-white">{item.name}</div>
                    {item.notes && (
                      <div className="text-[11px] text-amber-300 italic">
                        &bull; {item.notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <Button className="w-full mt-2 flex items-center justify-center gap-1.5 h-8">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark Ready
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

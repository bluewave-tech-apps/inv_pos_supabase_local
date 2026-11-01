import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ArrowLeft, ArrowUpRight, ArrowDownLeft, RefreshCw } from 'lucide-react'

export const Route = createFileRoute('/inventory/movements')({
  component: StockMovementsPage,
})

const starterMovements = [
  {
    id: 'mov-1',
    sku: 'BEV-ESP-001',
    type: 'INBOUND',
    qty: '+50',
    prev: 195,
    next: 245,
    ref: 'PO-2026-081',
    timestamp: '2026-11-01 14:20:00',
    variant: 'emerald' as const,
  },
  {
    id: 'mov-2',
    sku: 'BEV-ESP-001',
    type: 'OUTBOUND',
    qty: '-2',
    prev: 247,
    next: 245,
    ref: 'POS-ORD-9021',
    timestamp: '2026-11-01 15:10:00',
    variant: 'rose' as const,
  },
  {
    id: 'mov-3',
    sku: 'ING-ALM-102',
    type: 'ADJUSTMENT',
    qty: '-1',
    prev: 13,
    next: 12,
    ref: 'DAMAGED_CARTON',
    timestamp: '2026-11-01 16:05:00',
    variant: 'amber' as const,
  },
]

function StockMovementsPage() {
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
              Stock Ledger &amp; Movements
            </h1>
            <p className="text-xs text-slate-400">
              Audit trail of all inbound stock receipts, sales depletions, and manual adjustments.
            </p>
          </div>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Movement ID</TableHead>
            <TableHead>SKU</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Before / After</TableHead>
            <TableHead>Reference Document</TableHead>
            <TableHead className="text-right">Timestamp</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {starterMovements.map((mov) => (
            <TableRow key={mov.id}>
              <TableCell className="font-mono text-slate-400 text-xs">
                {mov.id}
              </TableCell>
              <TableCell className="font-mono text-amber-400 font-semibold">
                {mov.sku}
              </TableCell>
              <TableCell>
                <AirtableBadge variant={mov.variant} dot={true}>
                  {mov.type}
                </AirtableBadge>
              </TableCell>
              <TableCell className="text-right font-mono-numbers font-bold text-white">
                {mov.qty}
              </TableCell>
              <TableCell className="text-right font-mono-numbers text-slate-400">
                {mov.prev} &rarr; {mov.next}
              </TableCell>
              <TableCell className="font-mono text-xs text-slate-300">
                {mov.ref}
              </TableCell>
              <TableCell className="text-right font-mono text-[11px] text-slate-500">
                {mov.timestamp}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

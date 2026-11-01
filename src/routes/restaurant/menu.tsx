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
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { ArrowLeft, Plus } from 'lucide-react'

export const Route = createFileRoute('/restaurant/menu')({
  component: RestaurantMenuPage,
})

const starterMenuItems = [
  { id: '1', name: 'Double Espresso', category: 'Coffee', price: '$4.50', cost: '$0.85', status: 'ACTIVE' },
  { id: '2', name: 'Oat Milk Flat White', category: 'Coffee', price: '$5.25', cost: '$1.20', status: 'ACTIVE' },
  { id: '3', name: 'Truffle Mushroom Burger', category: 'Mains', price: '$16.50', cost: '$4.90', status: 'ACTIVE' },
]

function RestaurantMenuPage() {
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
              Restaurant Menu Catalog
            </h1>
            <p className="text-xs text-slate-400">
              Manage menu categories, pricing, item recipes, and kitchen routing.
            </p>
          </div>
        </div>

        <Button className="flex items-center gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          Add Menu Item
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Menu Item</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Selling Price</TableHead>
            <TableHead className="text-right">Food Cost</TableHead>
            <TableHead className="w-[120px] text-center">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {starterMenuItems.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-semibold text-white">
                {item.name}
              </TableCell>
              <TableCell>
                <AirtableBadge variant="slate" dot={false}>
                  {item.category}
                </AirtableBadge>
              </TableCell>
              <TableCell className="text-right font-mono-numbers text-amber-400 font-bold">
                {item.price}
              </TableCell>
              <TableCell className="text-right font-mono-numbers text-slate-400">
                {item.cost}
              </TableCell>
              <TableCell className="text-center">
                <AirtableBadge variant="emerald" dot={true}>
                  {item.status}
                </AirtableBadge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

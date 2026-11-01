import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ViewSwitcher, type ViewMode } from '@/components/design-system/ViewSwitcher'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Plus, Search, Filter, ArrowUpDown, Package, X } from 'lucide-react'
import { useInventoryViewStore } from '@/modules/inventory/stores/inventory-view.store'

export const Route = createFileRoute('/inventory/')({
  component: InventoryPage,
})

// Mock starter inventory data representing items
const starterInventory = [
  {
    id: 'prod-001',
    name: 'Espresso Arabica Premium Roast',
    sku: 'BEV-ESP-001',
    barcode: '893018274011',
    category: 'Beverage',
    price: '$4.50',
    stock: 245,
    minThreshold: 40,
    status: 'IN_STOCK',
    badgeVariant: 'emerald' as const,
  },
  {
    id: 'prod-002',
    name: 'Almond Milk 1L Barista Edition',
    sku: 'ING-ALM-102',
    barcode: '893018274022',
    category: 'Ingredients',
    price: '$3.80',
    stock: 12,
    minThreshold: 20,
    status: 'LOW_STOCK',
    badgeVariant: 'amber' as const,
  },
  {
    id: 'prod-003',
    name: 'Croissant French Butter Frozen',
    sku: 'BAK-CRS-004',
    barcode: '893018274033',
    category: 'Bakery',
    price: '$2.95',
    stock: 0,
    minThreshold: 15,
    status: 'OUT_OF_STOCK',
    badgeVariant: 'rose' as const,
  },
  {
    id: 'prod-004',
    name: 'Stainless Steel Takeout Tumbler 500ml',
    sku: 'MER-TUM-901',
    barcode: '893018274044',
    category: 'Merchandise',
    price: '$18.00',
    stock: 78,
    minThreshold: 10,
    status: 'IN_STOCK',
    badgeVariant: 'blue' as const,
  },
]

function InventoryPage() {
  const viewMode = useInventoryViewStore((s) => s.viewMode)
  const searchQuery = useInventoryViewStore((s) => s.searchQuery)
  const sortOrder = useInventoryViewStore((s) => s.sortOrder)
  const setViewMode = useInventoryViewStore((s) => s.setViewMode)
  const setSearchQuery = useInventoryViewStore((s) => s.setSearchQuery)
  const toggleSortOrder = useInventoryViewStore((s) => s.toggleSortOrder)
  const resetFilters = useInventoryViewStore((s) => s.resetFilters)

  const filteredInventory = starterInventory.filter((item) => {
    if (!searchQuery) return true
    const q = searchQuery.toLowerCase().trim()
    return (
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.barcode.includes(q) ||
      item.category.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-4">
      {/* Page Title & Actions Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white">
              Inventory &amp; Stock Catalog
            </h1>
            <AirtableBadge variant="purple" dot={false}>
              {starterInventory.length} SKUs
            </AirtableBadge>
          </div>
          <p className="text-xs text-slate-400">
            Real-time multi-location stock levels, SKU tracking, and reorder alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/inventory/movements"
            className="rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            Movements Log
          </Link>
          <Link
            to="/inventory/suppliers"
            className="rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            Suppliers
          </Link>
          <Button className="flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Add SKU
          </Button>
        </div>
      </div>

      {/* Airtable-style Control Bar with View Switcher & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-[#222d42] bg-[#111622] p-2">
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by SKU, name, barcode..."
              className="pl-8 h-7 text-xs bg-[#0b0e14]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <button
            onClick={toggleSortOrder}
            className="flex items-center gap-1 rounded border border-[#222d42] px-2.5 py-1 text-xs text-slate-400 hover:bg-[#1a2334] transition-colors"
          >
            <ArrowUpDown className="h-3 w-3" />
            Sort ({sortOrder.toUpperCase()})
          </button>
          {searchQuery && (
            <button
              onClick={resetFilters}
              className="text-xs text-amber-400 hover:underline px-1"
            >
              Reset
            </button>
          )}
        </div>

        <ViewSwitcher
          currentView={viewMode}
          onViewChange={(mode) => setViewMode(mode as ViewMode)}
          availableViews={['table', 'grid', 'list']}
        />
      </div>

      {/* ClickHouse High-Density Table with Monospace Numbers */}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[120px]">SKU Code</TableHead>
            <TableHead>Product Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Unit Price</TableHead>
            <TableHead className="text-right">Stock Qty</TableHead>
            <TableHead className="text-right">Min Threshold</TableHead>
            <TableHead className="w-[140px] text-center">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredInventory.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                No inventory items match filter &ldquo;{searchQuery}&rdquo;.
              </TableCell>
            </TableRow>
          ) : (
            filteredInventory.map((item) => (
              <TableRow key={item.id} className="cursor-pointer">
                <TableCell className="font-mono text-amber-400 font-medium">
                  {item.sku}
                </TableCell>
                <TableCell className="font-medium text-white flex items-center gap-2">
                  <Package className="h-3.5 w-3.5 text-slate-500" />
                  {item.name}
                </TableCell>
                <TableCell>
                  <AirtableBadge variant="slate" dot={false}>
                    {item.category}
                  </AirtableBadge>
                </TableCell>
                <TableCell className="text-right font-mono-numbers text-slate-200">
                  {item.price}
                </TableCell>
                <TableCell className="text-right font-mono-numbers font-bold text-white">
                  {item.stock}
                </TableCell>
                <TableCell className="text-right font-mono-numbers text-slate-400">
                  {item.minThreshold}
                </TableCell>
                <TableCell className="text-center">
                  <AirtableBadge variant={item.badgeVariant} dot={true}>
                    {item.status.replace(/_/g, ' ')}
                  </AirtableBadge>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

import React, { useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { SalesChannelInventoryAllocationDto } from '../../types/sales-channels.types'

interface ChannelAllocationsTableProps {
  allocations: SalesChannelInventoryAllocationDto[]
  warehouses: Array<{ warehouseId: string; warehouseCode: string; warehouseName: string }>
  variants: Array<{ id: string; sku: string; variantName: string }>
  isSaving: boolean
  errorMessage?: string | null
  onUpsertAllocation: (payload: {
    warehouseId: string
    productVariantId: string
    allocatedQuantity: string
    priority: number
    isActive: boolean
  }) => Promise<void>
}

export function ChannelAllocationsTable({
  allocations,
  warehouses,
  variants,
  isSaving,
  errorMessage,
  onUpsertAllocation,
}: ChannelAllocationsTableProps) {
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.warehouseId ?? '')
  const [productVariantId, setProductVariantId] = useState(variants[0]?.id ?? '')
  const [allocatedQuantity, setAllocatedQuantity] = useState('10')
  const [priority, setPriority] = useState(100)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Soft Warehouse Allocations (ALLOCATED Mode)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        <PermissionGate permission="sales_channels.inventory.allocations.manage">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end rounded-lg border border-slate-200 dark:border-[#1e2638] p-3">
            <div className="space-y-1">
              <Label>Warehouse</Label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-2 text-xs"
              >
                <option value="">Select warehouse...</option>
                {warehouses.map((w) => (
                  <option key={w.warehouseId} value={w.warehouseId}>
                    {w.warehouseCode} — {w.warehouseName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-1">
              <Label>Product Variant</Label>
              <select
                value={productVariantId}
                onChange={(e) => setProductVariantId(e.target.value)}
                className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-2 text-xs"
              >
                <option value="">Select variant...</option>
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.sku} — {v.variantName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Allocated Cap</Label>
              <Input
                value={allocatedQuantity}
                onChange={(e) => setAllocatedQuantity(e.target.value)}
                placeholder="10.0000"
              />
            </div>

            <div className="flex items-center gap-2">
              <Input
                type="number"
                className="w-20"
                min={1}
                max={1000}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
              />
              <Button
                size="sm"
                className="gap-1"
                disabled={!warehouseId || !productVariantId || isSaving}
                onClick={() =>
                  onUpsertAllocation({
                    warehouseId,
                    productVariantId,
                    allocatedQuantity,
                    priority: Number(priority) || 100,
                    isActive: true,
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Save
              </Button>
            </div>
          </div>
        </PermissionGate>

        {errorMessage && (
          <div className="rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-rose-700 dark:text-rose-200">
            {errorMessage}
          </div>
        )}

        <div className="rounded-md border border-slate-200 dark:border-[#1e2638] overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Warehouse</TableHead>
                <TableHead className="text-xs">Variant</TableHead>
                <TableHead className="text-xs">Allocated Cap</TableHead>
                <TableHead className="text-xs">Priority</TableHead>
                <TableHead className="text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {allocations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                    No soft allocations defined for this channel.
                  </TableCell>
                </TableRow>
              ) : (
                allocations.map((alloc) => (
                  <TableRow key={alloc.id}>
                    <TableCell className="font-mono">
                      {alloc.warehouseCode} ({alloc.warehouseName})
                    </TableCell>
                    <TableCell>
                      <span className="font-mono mr-1">{alloc.variantSku}</span>
                      {alloc.variantName}
                    </TableCell>
                    <TableCell className="font-mono font-semibold">
                      {alloc.allocatedQuantity}
                    </TableCell>
                    <TableCell>{alloc.priority}</TableCell>
                    <TableCell>
                      <Badge variant={alloc.isActive ? 'default' : 'secondary'}>
                        {alloc.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}


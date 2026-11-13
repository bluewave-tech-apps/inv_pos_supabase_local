import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from '@tanstack/react-table'
import { Plus, Search, Pause, Play, Copy, Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { PromotionStatusBadge } from './PromotionStatusBadge'
import type { PromotionDto } from '../types/promotions.types'

interface PromotionsListTableProps {
  items: PromotionDto[]
  isLoading: boolean
  onPause: (promotionId: string) => Promise<void>
  onResume: (promotionId: string) => Promise<void>
  onClone: (promo: PromotionDto) => Promise<void>
  onFilterChange: (filters: { search?: string; status?: string }) => void
}

export function PromotionsListTable({
  items,
  isLoading,
  onPause,
  onResume,
  onClone,
  onFilterChange,
}: PromotionsListTableProps) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const columns = useMemo<ColumnDef<PromotionDto>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        cell: ({ row }) => (
          <Link
            to="/promotions/$promotionId"
            params={{ promotionId: row.original.id }}
            className="font-mono font-semibold text-primary hover:underline"
          >
            {row.original.code}
          </Link>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Promotion Name',
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.name}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.promotionType.replace(/_/g, ' ')} • v{row.original.currentVersionNumber}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <PromotionStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'priority',
        header: 'Priority',
        cell: ({ row }) => <span className="font-mono">{row.original.priority}</span>,
      },
      {
        id: 'validity',
        header: 'Validity Window',
        cell: ({ row }) => (
          <div className="text-xs text-muted-foreground">
            <div>{new Date(row.original.validFrom).toLocaleDateString()}</div>
            <div>→ {new Date(row.original.validTo).toLocaleDateString()}</div>
          </div>
        ),
      },
      {
        id: 'usage',
        header: 'Uses / Spent',
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-medium">{row.original.currentTotalUses}</span>
            {row.original.maxTotalUses ? ` / ${row.original.maxTotalUses}` : ' / ∞'}
            <div className="text-muted-foreground">${row.original.currentDiscountSpent}</div>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Link to="/promotions/$promotionId" params={{ promotionId: row.original.id }}>
              <Button variant="ghost" size="icon" title="Inspect details">
                <Eye className="h-4 w-4" />
              </Button>
            </Link>
            <PermissionGate permission="promotions.promotion.pause">
              {row.original.status === 'ACTIVE' && (
                <Button
                  variant="ghost"
                  size="icon"
                  title="Pause promotion"
                  onClick={() => onPause(row.original.id)}
                >
                  <Pause className="h-4 w-4 text-amber-600" />
                </Button>
              )}
              {row.original.status === 'PAUSED' && (
                <Button
                  variant="ghost"
                  size="icon"
                  title="Resume promotion"
                  onClick={() => onResume(row.original.id)}
                >
                  <Play className="h-4 w-4 text-emerald-600" />
                </Button>
              )}
            </PermissionGate>
            <PermissionGate permission="promotions.promotion.clone">
              <Button
                variant="ghost"
                size="icon"
                title="Clone promotion"
                onClick={() => onClone(row.original)}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </PermissionGate>
          </div>
        ),
      },
    ],
    [onClone, onPause, onResume]
  )

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-xl">Promotions Catalog</CardTitle>
          <p className="text-sm text-muted-foreground">
            Manage commercial offers, versions, approvals, stacking priorities, and budgets.
          </p>
        </div>
        <PermissionGate permission="promotions.promotion.create">
          <Link to="/promotions/create">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              Create Promotion
            </Button>
          </Link>
        </PermissionGate>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search code or promotion name..."
              value={search}
              onChange={(e) => {
                const v = e.target.value
                setSearch(v)
                onFilterChange({ search: v || undefined, status: status || undefined })
              }}
            />
          </div>
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={status}
            onChange={(e) => {
              const v = e.target.value
              setStatus(v)
              onFilterChange({ search: search || undefined, status: v || undefined })
            }}
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="REJECTED">Rejected</option>
            <option value="EXPIRED">Expired</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>

        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => (
                    <TableHead key={header.id}>
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                    Loading promotions...
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                    No promotions match the current filters.
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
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


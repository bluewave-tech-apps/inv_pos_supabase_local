import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { formatLocaleDate } from '@/lib/i18n/format'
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
  const { t, i18n } = useTranslation('promotions')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const columns = useMemo<ColumnDef<PromotionDto>[]>(
    () => [
      {
        accessorKey: 'code',
        header: t('list.colCode'),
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
        header: t('list.colName'),
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.name}</div>
            <div className="text-xs text-muted-foreground">
              {t(`types.${row.original.promotionType}`, {
                defaultValue: row.original.promotionType.replace(/_/g, ' '),
              })}{' '}
              • v{row.original.currentVersionNumber}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: t('list.colStatus'),
        cell: ({ row }) => <PromotionStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'priority',
        header: t('list.colPriority'),
        cell: ({ row }) => <span className="font-mono">{row.original.priority}</span>,
      },
      {
        id: 'validity',
        header: t('list.colValidity'),
        cell: ({ row }) => (
          <div className="text-xs text-muted-foreground">
            <div>{formatLocaleDate(row.original.validFrom, i18n.language)}</div>
            <div>
              <span className="inline-block rtl:rotate-180">→</span>{' '}
              {formatLocaleDate(row.original.validTo, i18n.language)}
            </div>
          </div>
        ),
      },
      {
        id: 'usage',
        header: t('list.colUsage'),
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-medium">{row.original.currentTotalUses}</span>
            {row.original.maxTotalUses ? ` / ${row.original.maxTotalUses}` : ' / ∞'}
            <div className="text-muted-foreground font-mono">${row.original.currentDiscountSpent}</div>
          </div>
        ),
      },
      {
        id: 'actions',
        header: t('list.colActions'),
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Link to="/promotions/$promotionId" params={{ promotionId: row.original.id }}>
              <Button variant="ghost" size="icon" title={t('list.inspectTooltip')}>
                <Eye className="h-4 w-4" />
              </Button>
            </Link>
            <PermissionGate permission="promotions.promotion.pause">
              {row.original.status === 'ACTIVE' && (
                <Button
                  variant="ghost"
                  size="icon"
                  title={t('list.pauseTooltip')}
                  onClick={() => onPause(row.original.id)}
                >
                  <Pause className="h-4 w-4 text-amber-600" />
                </Button>
              )}
              {row.original.status === 'PAUSED' && (
                <Button
                  variant="ghost"
                  size="icon"
                  title={t('list.resumeTooltip')}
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
                title={t('list.cloneTooltip')}
                onClick={() => onClone(row.original)}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </PermissionGate>
          </div>
        ),
      },
    ],
    [onClone, onPause, onResume, t, i18n.language]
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
          <CardTitle className="text-xl">{t('list.title')}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('list.subtitle')}
          </p>
        </div>
        <PermissionGate permission="promotions.promotion.create">
          <Link to="/promotions/create">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              {t('list.createPromotionBtn')}
            </Button>
          </Link>
        </PermissionGate>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="ps-9"
              placeholder={t('list.searchPlaceholder')}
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
            <option value="">{t('common.allStatuses')}</option>
            <option value="DRAFT">{t('status.DRAFT')}</option>
            <option value="PENDING_APPROVAL">{t('status.PENDING_APPROVAL')}</option>
            <option value="APPROVED">{t('status.APPROVED')}</option>
            <option value="SCHEDULED">{t('status.SCHEDULED')}</option>
            <option value="ACTIVE">{t('status.ACTIVE')}</option>
            <option value="PAUSED">{t('status.PAUSED')}</option>
            <option value="REJECTED">{t('status.REJECTED')}</option>
            <option value="EXPIRED">{t('status.EXPIRED')}</option>
            <option value="ARCHIVED">{t('status.ARCHIVED')}</option>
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
                    {t('list.loading')}
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                    {t('list.empty')}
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


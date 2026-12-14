import React, { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { motion } from 'framer-motion'
import {
  Eye,
  Pencil,
  PlayCircle,
  PauseCircle,
  Search,
  Trash2,
  ShieldCheck,
  Store,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { useSalesChannelsStore } from '../../stores/sales-channels.store'
import { getLocalizedChannelName } from '../../utils/sales-channels-i18n'
import type {
  SalesChannelDto,
  SalesChannelStatus,
  SalesChannelTypeDto,
} from '../../types/sales-channels.types'
import { SalesChannelStatusBadge } from './SalesChannelStatusBadge'

interface SalesChannelsTableProps {
  items: SalesChannelDto[]
  channelTypes: SalesChannelTypeDto[]
  total: number
  page: number
  totalPages: number
  isLoading: boolean
  onLifecycleAction: (
    channel: SalesChannelDto,
    action: 'activate' | 'deactivate' | 'suspend' | 'delete'
  ) => void
}

export function SalesChannelsTable({
  items,
  channelTypes,
  total,
  page,
  totalPages,
  isLoading,
  onLifecycleAction,
}: SalesChannelsTableProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const {
    searchQuery,
    statusFilter,
    channelTypeFilter,
    isInternalFilter,
    setSearchQuery,
    setStatusFilter,
    setChannelTypeFilter,
    setIsInternalFilter,
    setPage,
    resetFilters,
  } = useSalesChannelsStore()

  const columns = useMemo<ColumnDef<SalesChannelDto>[]>(
    () => [
      {
        accessorKey: 'code',
        header: () => t('core.table.code'),
        cell: ({ row }) => (
          <Link
            to="/sales-channels/$channelId"
            params={{ channelId: row.original.id }}
            className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            {row.original.code}
          </Link>
        ),
      },
      {
        accessorKey: 'name',
        header: () => t('fields.name'),
        cell: ({ row }) => {
          const primaryName = getLocalizedChannelName(row.original, i18n.language)
          const secondaryName = i18n.language?.startsWith('ar')
            ? row.original.name
            : row.original.nameAr
          return (
            <div className="space-y-0.5">
              <div className="font-medium text-sm">{primaryName}</div>
              {secondaryName && secondaryName !== primaryName && (
                <div
                  className="text-xs text-muted-foreground"
                  dir={i18n.language?.startsWith('ar') ? 'ltr' : 'rtl'}
                >
                  {secondaryName}
                </div>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: 'channelTypeName',
        header: () => t('fields.channelType'),
        cell: ({ row }) => {
          const matchedType = channelTypes.find(
            (ct) => ct.code === row.original.channelTypeCode,
          )
          const typeLabel = matchedType
            ? getLocalizedChannelName(matchedType, i18n.language)
            : row.original.channelTypeName
          return (
            <div className="flex items-center gap-1.5">
              <Store className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-xs">{typeLabel}</span>
              <Badge variant="outline" className="text-[10px]">
                {row.original.isInternal
                  ? t('core.labels.internal')
                  : t('core.labels.external')}
              </Badge>
            </div>
          )
        },
      },
      {
        accessorKey: 'defaultCurrencyCode',
        header: () => t('core.table.currency'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.defaultCurrencyCode ?? `#${row.original.defaultCurrencyId}`}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: () => t('fields.status'),
        cell: ({ row }) => <SalesChannelStatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: () => (
          <div className="text-end">
            {t('core.table.actions')}
          </div>
        ),
        cell: ({ row }) => {
          const ch = row.original
          return (
            <div className="flex items-center justify-end gap-1">
              <Link
                to="/sales-channels/$channelId"
                params={{ channelId: ch.id }}
              >
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  title={t('core.table.viewHub')}
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
              </Link>

              <PermissionGate permission="sales_channels.update">
                <Link
                  to="/sales-channels/$channelId/edit"
                  params={{ channelId: ch.id }}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    title={t('core.table.edit')}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </PermissionGate>

              {ch.status !== 'ACTIVE' && ch.status !== 'ARCHIVED' && (
                <PermissionGate permission="sales_channels.activate">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-emerald-600 hover:text-emerald-700"
                    title={t('core.table.activate')}
                    onClick={() => onLifecycleAction(ch, 'activate')}
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}

              {ch.status === 'ACTIVE' && (
                <PermissionGate permission="sales_channels.deactivate">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-amber-600 hover:text-amber-700"
                    title={t('core.table.deactivateOrSuspend')}
                    onClick={() => onLifecycleAction(ch, 'deactivate')}
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}

              {ch.status !== 'ACTIVE' && (
                <PermissionGate permission="sales_channels.delete">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-rose-600 hover:text-rose-700"
                    title={t('core.table.deleteUnused')}
                    onClick={() => onLifecycleAction(ch, 'delete')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}
            </div>
          )
        },
      },
    ],
    [channelTypes, i18n.language, onLifecycleAction, t]
  )

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-500" />
            {t('core.directory.title')}
            <Badge variant="secondary" className="ms-1 font-mono text-xs">
              {total}
            </Badge>
          </CardTitle>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute start-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('core.filters.searchPlaceholder')}
                className="ps-8 h-8 text-xs"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as SalesChannelStatus | 'ALL')
              }
              className="h-8 rounded-md border border-border bg-card px-2.5 text-xs"
            >
              <option value="ALL">
                {t('core.filters.allStatuses')}
              </option>
              <option value="DRAFT">{t('statuses.DRAFT')}</option>
              <option value="ACTIVE">{t('statuses.ACTIVE')}</option>
              <option value="INACTIVE">{t('statuses.INACTIVE')}</option>
              <option value="SUSPENDED">{t('statuses.SUSPENDED')}</option>
              <option value="ARCHIVED">{t('statuses.ARCHIVED')}</option>
            </select>

            <select
              value={channelTypeFilter}
              onChange={(e) => setChannelTypeFilter(e.target.value)}
              className="h-8 rounded-md border border-border bg-card px-2.5 text-xs"
            >
              <option value="ALL">
                {t('core.filters.allTypes')}
              </option>
              {channelTypes.map((ct) => (
                <option key={ct.id} value={ct.code}>
                  {getLocalizedChannelName(ct, i18n.language)}
                </option>
              ))}
            </select>

            <select
              value={isInternalFilter}
              onChange={(e) =>
                setIsInternalFilter(
                  e.target.value as 'ALL' | 'INTERNAL' | 'EXTERNAL'
                )
              }
              className="h-8 rounded-md border border-border bg-card px-2.5 text-xs"
            >
              <option value="ALL">
                {t('core.filters.allOwnership')}
              </option>
              <option value="INTERNAL">
                {t('core.labels.internal')}
              </option>
              <option value="EXTERNAL">
                {t('core.labels.external')}
              </option>
            </select>

            {(searchQuery ||
              statusFilter !== 'ALL' ||
              channelTypeFilter !== 'ALL' ||
              isInternalFilter !== 'ALL') && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={resetFilters}
              >
                {t('core.filters.reset')}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="rounded-md border border-border overflow-hidden">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => (
                    <TableHead key={header.id} className="text-xs">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    {t('core.directory.loading')}
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    {t('core.directory.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row, idx) => (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.15, delay: Math.min(idx * 0.02, 0.2) }}
                    className="border-b transition-colors hover:bg-muted/40"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="py-2.5">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </motion.tr>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {totalPages > 1 && (
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {t('core.pagination.pageOf', { page, totalPages })}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                {t('core.actions.previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t('core.actions.next')}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}


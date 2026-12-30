import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { Ban, Edit, Layers, Percent, Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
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
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  deactivateTaxServerFn,
  listTaxesServerFn,
} from '@/modules/taxes/api/tax-management.server'
import type { TaxSummaryDto } from '@/modules/taxes/services/tax-management.service'
import { TaxStatusBadge } from '../ui/TaxStatusBadge'
import { TaxEmptyState, TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

export function TaxListPage() {
  const { t } = useTranslation('taxes')
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  const taxesQuery = useQuery({
    queryKey: ['taxes', 'list', search, statusFilter],
    queryFn: () =>
      listTaxesServerFn({
        data: {
          search: search || undefined,
          isActive:
            statusFilter === 'all' ? undefined : statusFilter === 'active',
        },
      }),
  })

  const deactivateMutation = useMutation({
    mutationFn: (taxId: string) =>
      deactivateTaxServerFn({
        data: { taxId, reason: 'Deactivated from Tax Master List' },
      }),
    onSuccess: () => {
      toast.success('Tax deactivated')
      queryClient.invalidateQueries({ queryKey: ['taxes'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to deactivate tax')
    },
  })

  const columns = useMemo<ColumnDef<TaxSummaryDto>[]>(
    () => [
      {
        accessorKey: 'code',
        header: t('fields.code'),
        cell: ({ row }) => (
          <Link
            to="/taxes/$taxId"
            params={{ taxId: row.original.id }}
            className="font-mono font-medium text-primary hover:underline"
          >
            {row.original.code}
          </Link>
        ),
      },
      {
        accessorKey: 'name',
        header: t('fields.name'),
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.name}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.taxTypeName} · {row.original.taxCategoryName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'calculationMethod',
        header: t('fields.method'),
        cell: ({ row }) => (
          <span className="text-xs font-medium">
            {row.original.calculationMethod}
            {row.original.isCompound ? ' (Compound)' : ''}
          </span>
        ),
      },
      {
        id: 'effectiveRate',
        header: t('fields.rate'),
        cell: ({ row }) => {
          const item = row.original
          if (item.calculationMethod === 'FIXED') {
            return (
              <span className="font-mono">
                {item.currentFixedAmount ? `${Number(item.currentFixedAmount).toFixed(2)} / unit` : '—'}
              </span>
            )
          }
          return (
            <span className="font-mono">
              {item.currentRate ? `${Number(item.currentRate).toFixed(2)}%` : '—'}
            </span>
          )
        },
      },
      {
        accessorKey: 'calculationSequence',
        header: t('fields.sequence'),
        cell: ({ row }) => <span className="font-mono">{row.original.calculationSequence}</span>,
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => <TaxStatusBadge isActive={row.original.isActive} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-2">
            <PermissionGate permission="taxes.update">
              <Button asChild size="sm" variant="outline">
                <Link to="/taxes/$taxId" params={{ taxId: row.original.id }}>
                  <Edit className="h-3.5 w-3.5 mr-1" />
                  {t('actions.edit')}
                </Link>
              </Button>
            </PermissionGate>
            {row.original.isActive && (
              <PermissionGate permission="taxes.deactivate">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={deactivateMutation.isPending}
                  onClick={() => deactivateMutation.mutate(row.original.id)}
                >
                  <Ban className="h-3.5 w-3.5 mr-1 text-amber-600" />
                  {t('actions.deactivate')}
                </Button>
              </PermissionGate>
            )}
          </div>
        ),
      },
    ],
    [t, deactivateMutation],
  )

  const table = useReactTable({
    data: taxesQuery.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <ScreenGuard screenKey="taxes.list">
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Percent className="h-6 w-6 text-primary" />
              {t('pages.listTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <PermissionGate permission="tax_groups.view">
              <Button asChild variant="outline">
                <Link to="/taxes/groups">
                  <Layers className="h-4 w-4 mr-1.5" />
                  {t('pages.groupsTitle')}
                </Link>
              </Button>
            </PermissionGate>
            <PermissionGate permission="taxes.create">
              <Button asChild>
                <Link to="/taxes/new">
                  <Plus className="h-4 w-4 mr-1.5" />
                  {t('actions.createTax')}
                </Link>
              </Button>
            </PermissionGate>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base">{t('pages.listTitle')}</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search code or name..."
                    className="pl-8"
                  />
                </div>
                <div className="flex rounded-md border p-0.5 text-xs">
                  {(['all', 'active', 'inactive'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`px-2.5 py-1 rounded-sm capitalize ${
                        statusFilter === s ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {taxesQuery.isLoading ? (
              <TaxLoadingState />
            ) : taxesQuery.isError ? (
              <TaxErrorState
                message={taxesQuery.error instanceof Error ? taxesQuery.error.message : 'Failed to load taxes'}
                onRetry={() => taxesQuery.refetch()}
              />
            ) : (taxesQuery.data?.length ?? 0) === 0 ? (
              <TaxEmptyState title={t('empty.taxes')} />
            ) : (
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((hg) => (
                    <TableRow key={hg.id}>
                      {hg.headers.map((header) => (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : flexRender(header.column.columnDef.header, header.getContext())}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id}>
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </ScreenGuard>
  )
}

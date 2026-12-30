import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Eye,
  Plus,
  Search,
} from 'lucide-react'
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
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { useRefundsList } from '../../api/useRefunds'
import type { RefundRequestDTO, RefundStatus } from '../../types/refund.types'
import {
  RefundInventoryStatusBadge,
  RefundPaymentStatusBadge,
  RefundTypeBadge,
  RefundWorkflowStatusBadge,
} from '../ui/RefundStatusBadges'

export function RefundRequestsListPage() {
  const { t } = useTranslation('refunds')
  const { hasPermission: can } = useAuthorization()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<RefundStatus | ''>('')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useRefundsList({
    search: search || undefined,
    status: statusFilter || undefined,
    page,
    pageSize: 20,
  })

  const canCreate = can('refunds.request.create') || can('refunds.create')
  const canApprove = can('refunds.approval.approve') || can('refunds.approve')
  const canInspect = can('refunds.inspection.inspect_items') || can('refunds.inspect_items')
  const canPay = can('refunds.payment.process') || can('refunds.process_payment')

  const columns = useMemo<ColumnDef<RefundRequestDTO>[]>(
    () => [
      {
        accessorKey: 'refundNumber',
        header: () => t('fields.refundNumber', 'Refund #'),
        cell: ({ row }) => (
          <Link
            to="/refunds/$refundId"
            params={{ refundId: row.original.id }}
            className="font-mono font-semibold text-amber-600 hover:underline dark:text-amber-400"
          >
            {row.original.refundNumber}
          </Link>
        ),
      },
      {
        accessorKey: 'salesInvoiceNumber',
        header: () => t('fields.invoiceNumber', 'Invoice #'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.salesInvoiceNumber ?? t('labels.noInvoice', 'No Receipt')}
          </span>
        ),
      },
      {
        accessorKey: 'customerName',
        header: () => t('fields.customer', 'Customer'),
        cell: ({ row }) => row.original.customerName ?? '—',
      },
      {
        accessorKey: 'refundType',
        header: () => t('fields.refundType', 'Type'),
        cell: ({ row }) => <RefundTypeBadge refundType={row.original.refundType} />,
      },
      {
        accessorKey: 'status',
        header: () => t('fields.status', 'Status'),
        cell: ({ row }) => <RefundWorkflowStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'paymentStatus',
        header: () => t('fields.paymentStatus', 'Payment'),
        cell: ({ row }) => <RefundPaymentStatusBadge status={row.original.paymentStatus} />,
      },
      {
        accessorKey: 'inventoryStatus',
        header: () => t('fields.inventoryStatus', 'Inventory'),
        cell: ({ row }) => (
          <RefundInventoryStatusBadge status={row.original.inventoryStatus} />
        ),
      },
      {
        accessorKey: 'totalAmount',
        header: () => t('fields.totalAmount', 'Total'),
        cell: ({ row }) => (
          <span className="font-mono font-semibold">
            {Number(row.original.totalAmount).toFixed(2)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => t('fields.actions', 'Actions'),
        cell: ({ row }) => {
          const r = row.original
          return (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/refunds/$refundId" params={{ refundId: r.id }}>
                  <Eye className="h-3.5 w-3.5 me-1" />
                  {t('actions.view', 'View')}
                </Link>
              </Button>
              {canApprove && r.status === 'PENDING_APPROVAL' && (
                <Button variant="outline" size="sm" asChild>
                  <Link to="/refunds/$refundId/approve" params={{ refundId: r.id }}>
                    <CheckCircle2 className="h-3.5 w-3.5 me-1 text-amber-500" />
                    {t('actions.review', 'Review')}
                  </Link>
                </Button>
              )}
              {canInspect &&
                r.requiresPhysicalReturn &&
                ['APPROVED', 'RECEIVED', 'INSPECTION_PENDING'].includes(r.status) && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/refunds/$refundId/inspect" params={{ refundId: r.id }}>
                      <ClipboardCheck className="h-3.5 w-3.5 me-1 text-cyan-500" />
                      {t('actions.inspect', 'Inspect')}
                    </Link>
                  </Button>
                )}
              {canPay &&
                ['APPROVED', 'INSPECTED', 'PROCESSING', 'PARTIALLY_COMPLETED'].includes(
                  r.status,
                ) &&
                r.paymentStatus !== 'REFUNDED' && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/refunds/$refundId/payment" params={{ refundId: r.id }}>
                      <CreditCard className="h-3.5 w-3.5 me-1 text-emerald-500" />
                      {t('actions.pay', 'Pay')}
                    </Link>
                  </Button>
                )}
            </div>
          )
        },
      },
    ],
    [canApprove, canInspect, canPay, t],
  )

  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t('pages.listTitle', 'Refund Requests')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t(
              'pages.listSubtitle',
              'Unified queue of omnichannel refunds across approval, warehouse inspection, and settlement tracks.',
            )}
          </p>
        </div>
        {canCreate && (
          <Button asChild>
            <Link to="/refunds/new">
              <Plus className="h-4 w-4 me-2" />
              {t('actions.createRefund', 'New Refund Request')}
            </Link>
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t('filters.title', 'Filter Queue')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-60">
            <Search className="h-4 w-4 absolute start-3 top-2.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder={t('filters.searchPlaceholder', 'Search refund #, invoice #, customer...')}
              className="ps-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as RefundStatus | '')
              setPage(1)
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">{t('filters.allStatuses', 'All Statuses')}</option>
            {(
              [
                'DRAFT',
                'PENDING_APPROVAL',
                'APPROVED',
                'RECEIVED',
                'INSPECTION_PENDING',
                'INSPECTED',
                'PROCESSING',
                'PARTIALLY_COMPLETED',
                'COMPLETED',
                'REJECTED',
                'CANCELLED',
              ] as RefundStatus[]
            ).map((st) => (
              <option key={st} value={st}>
                {t(`statuses.${st}`, st)}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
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
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-10 text-center text-sm text-muted-foreground">
                    {t('common.loading', 'Loading...')}
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-10 text-center text-sm text-muted-foreground">
                    {t('common.empty', 'No refund requests match your filters.')}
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
        </CardContent>
      </Card>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {t('pagination.summary', 'Page {{page}} of {{total}}', {
              page: data.page,
              total: data.totalPages,
            })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t('pagination.prev', 'Previous')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t('pagination.next', 'Next')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

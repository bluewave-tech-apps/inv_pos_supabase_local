import React, { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { ArrowLeft, History, Receipt, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { listPOSSalesHistoryServerFn } from '@/modules/pos/api/pos-checkout.api'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'
import { formatPosMoney, type PosCurrencyInfo } from '@/modules/pos/utils/pos-format'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { OrderPriceHistoryTab } from '@/modules/sales/components/orders/OrderPriceHistoryTab'

export const Route = createFileRoute('/pos/history')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.historyTitle'),
      description: i18nInstance.t('pos:opsSeo.historyDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosSalesHistoryPage,
})

interface SaleHistoryRow {
  id: string
  invoiceNumber: string
  status: string
  paymentStatus: string
  terminalCode: string | null
  customerName: string
  cashierName: string | null
  currency?: PosCurrencyInfo
  grandTotal: string
  paidAmount: string
  lineCount: number
  postedAt: string
}

function PosSalesHistoryPage() {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const { selectedTerminalId } = usePOSCartStore()
  const [search, setSearch] = useState('')
  const [historyInvoice, setHistoryInvoice] = useState<{ id: string; number: string } | null>(null)

  const { data: sales = [], isLoading } = useQuery({
    queryKey: ['pos-sales-history', selectedTerminalId, search],
    queryFn: () =>
      listPOSSalesHistoryServerFn({
        data: {
          terminalId: selectedTerminalId || undefined,
          search: search.trim() || undefined,
          limit: 100,
        },
      }),
  })

  const columns = useMemo<ColumnDef<SaleHistoryRow>[]>(
    () => [
      {
        accessorKey: 'invoiceNumber',
        header: () => t('opsRoutes.history.colInvoice'),
        cell: ({ row }) => (
          <Link
            to="/pos/receipt/$invoiceId"
            params={{ invoiceId: row.original.id }}
            className="font-mono font-semibold text-xs text-primary hover:underline"
          >
            {row.original.invoiceNumber}
          </Link>
        ),
      },
      {
        accessorKey: 'terminalCode',
        header: () => t('opsRoutes.history.colTerminal'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.terminalCode || '-'}</span>
        ),
      },
      {
        accessorKey: 'customerName',
        header: () => t('opsRoutes.history.colCustomer'),
        cell: ({ row }) => <span className="text-xs">{row.original.customerName}</span>,
      },
      {
        accessorKey: 'cashierName',
        header: () => t('opsRoutes.history.colCashier'),
        cell: ({ row }) => <span className="text-xs">{row.original.cashierName || '-'}</span>,
      },
      {
        accessorKey: 'paymentStatus',
        header: () => t('opsRoutes.history.colPayment'),
        cell: ({ row }) => (
          <Badge variant={row.original.paymentStatus === 'PAID' ? 'default' : 'secondary'}>
            {t(`opsRoutes.history.paymentStatuses.${row.original.paymentStatus}`, {
              defaultValue: row.original.paymentStatus,
            })}
          </Badge>
        ),
      },
      {
        accessorKey: 'grandTotal',
        header: () => <div className="text-end">{t('opsRoutes.history.colTotal')}</div>,
        cell: ({ row }) => (
          <div className="text-end font-mono-numbers font-semibold text-xs">
            {formatPosMoney(row.original.grandTotal, row.original.currency)}
          </div>
        ),
      },
      {
        accessorKey: 'postedAt',
        header: () => t('opsRoutes.history.colDate'),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {new Date(row.original.postedAt).toLocaleString(locale)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-end">{t('opsRoutes.history.colReceipt')}</div>,
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <PermissionGate permission="sales.pricing.audit.view">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() =>
                  setHistoryInvoice({
                    id: row.original.id,
                    number: row.original.invoiceNumber,
                  })
                }
              >
                <History className="h-3.5 w-3.5 me-1" />
                {t('opsRoutes.history.priceHistory')}
              </Button>
            </PermissionGate>
            <Button size="sm" variant="ghost" asChild className="h-7 text-xs">
              <Link to="/pos/receipt/$invoiceId" params={{ invoiceId: row.original.id }}>
                <Receipt className="h-3.5 w-3.5 me-1" />
                {t('opsRoutes.history.view')}
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [t, locale]
  )

  const table = useReactTable({
    data: sales,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <ScreenGuard screenKey="pos.ops.history">
      <div className="mx-auto max-w-7xl space-y-6 p-6 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.terminal')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <History className="h-5 w-5 text-primary" />
                {t('opsRoutes.history.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.history.subtitle')}
              </p>
            </div>
          </div>

          <div className="relative w-72">
            <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('opsRoutes.history.searchPlaceholder')}
              className="ps-9"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="rounded-lg border p-10 text-center text-sm text-muted-foreground">
            {t('opsRoutes.history.loading')}
          </div>
        ) : (
          <div className="rounded-md border">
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
                {table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                      {t('opsRoutes.history.empty')}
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
        )}

        <Dialog open={Boolean(historyInvoice)} onOpenChange={(open) => !open && setHistoryInvoice(null)}>
          <DialogContent className="max-w-4xl">
            <DialogHeader>
              <DialogTitle>
                {t('opsRoutes.history.priceHistoryDialogTitle', {
                  number: historyInvoice?.number ?? '',
                })}
              </DialogTitle>
            </DialogHeader>
            {historyInvoice && (
              <OrderPriceHistoryTab
                salesInvoiceId={historyInvoice.id}
                title={t('opsRoutes.history.auditLogTitle', { number: historyInvoice.number })}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ScreenGuard>
  )
}


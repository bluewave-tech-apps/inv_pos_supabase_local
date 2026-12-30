/**
 * Sales Returns List Route
 * Feature: 010-transactions-management (US4: T039)
 */

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { ArrowLeftRight, Plus, RefreshCw, RotateCcw, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import i18n from '@/lib/i18n'
import { formatLocaleCurrency, formatLocaleDate } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { listSalesReturnsServerFn } from '@/modules/returns/api/sales-returns.api'

interface SalesReturnListRow {
  id: string
  returnNumber: string
  originalInvoiceNumber: string
  customerName: string
  returnDate: string
  status: string
  totalRefundAmount: string | number
  lines: Array<{
    id: string
    condition: string
    targetStockStatus: string
  }>
}

export const Route = createFileRoute('/returns/')({
  beforeLoad: () => {
    throw redirect({ to: '/refunds/list' })
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t(
        'returns:seo.indexTitle',
        'Sales Returns & Inspections | Enterprise POS & Inventory',
      ),
      description: i18n.t(
        'returns:seo.indexDesc',
        'Track returned customer items, multi-condition stock dispositions, and credit notes.',
      ),
    }),
  }),
  component: SalesReturnsListPage,
})

function SalesReturnsListPage() {
  const { t, i18n: i18nHook } = useTranslation('returns')
  const [search, setSearch] = useState('')

  const {
    data: returns = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['sales-returns', search],
    queryFn: () =>
      listSalesReturnsServerFn({
        data: { search: search || undefined, limit: 50 },
      }),
  })

  const rows = returns as SalesReturnListRow[]

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <RotateCcw className="w-6 h-6 text-primary" />
            {t('pages.list.heading')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('pages.list.subheading')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/returns/exchanges">
            <Button variant="outline" size="sm">
              <ArrowLeftRight className="w-4 h-4 me-1.5" />
              {t('pages.list.exchangesBtn')}
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="w-4 h-4 me-1.5" />
            {t('pages.list.refreshBtn')}
          </Button>
          <Link to="/returns/new">
            <Button size="sm">
              <Plus className="w-4 h-4 me-1.5" />
              {t('pages.list.newReturnBtn')}
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="relative">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('pages.list.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('pages.list.colReturnNumber')}</TableHead>
                <TableHead>{t('pages.list.colOriginalInvoice')}</TableHead>
                <TableHead>{t('pages.list.colCustomer')}</TableHead>
                <TableHead>{t('pages.list.colDate')}</TableHead>
                <TableHead>{t('pages.list.colStatus')}</TableHead>
                <TableHead>{t('pages.list.colDispositions')}</TableHead>
                <TableHead className="text-end">{t('pages.list.colTotalRefund')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {t('pages.list.loading')}
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {t('pages.list.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((ret) => (
                  <TableRow key={ret.id}>
                    <TableCell className="font-mono font-medium">{ret.returnNumber}</TableCell>
                    <TableCell className="font-mono">{ret.originalInvoiceNumber}</TableCell>
                    <TableCell>{ret.customerName}</TableCell>
                    <TableCell>{formatLocaleDate(ret.returnDate, i18nHook.language)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{t(`status.${ret.status}`, ret.status)}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {ret.lines.map((l) => (
                          <Badge key={l.id} variant="secondary" className="text-[10px]">
                            {t(`conditions.${l.condition}`, l.condition)} →{' '}
                            {t(`stockStatuses.${l.targetStockStatus}`, l.targetStockStatus)}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-end font-semibold">
                      {formatLocaleCurrency(ret.totalRefundAmount, 'EGP', i18nHook.language)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

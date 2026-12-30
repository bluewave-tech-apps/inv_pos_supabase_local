/**
 * Product Exchanges View & Route
 * Feature: 010-transactions-management (US5: T044)
 */

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { AlertCircle, ArrowLeftRight, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import i18n from '@/lib/i18n'
import { formatLocaleCurrency } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { listProductExchangesServerFn } from '@/modules/returns/api/product-exchanges.api'

interface ProductExchangeRow {
  id: string
  salesReturnNumber: string
  replacementInvoiceNumber: string
  customerName: string
  returnCreditAmount: string | number
  replacementTotalAmount: string | number
  netDifference: string | number
  settlementDirection: string
}

export const Route = createFileRoute('/returns/exchanges')({
  beforeLoad: () => {
    throw redirect({ to: '/refunds/list' })
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t(
        'returns:seo.exchangesTitle',
        'Product Exchanges | Enterprise POS & Inventory',
      ),
      description: i18n.t(
        'returns:seo.exchangesDesc',
        'Review linked sales return and replacement invoice pairs with differential settlements.',
      ),
    }),
  }),
  component: ProductExchangesPage,
})

function ProductExchangesPage() {
  const { t, i18n: i18nHook } = useTranslation('returns')

  const {
    data: exchanges = [],
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['product-exchanges'],
    queryFn: () => listProductExchangesServerFn({ data: { limit: 50 } }),
  })

  const rows = exchanges as ProductExchangeRow[]

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ArrowLeftRight className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold text-foreground">{t('pages.exchanges.heading')}</h1>
            <p className="text-sm text-muted-foreground">{t('pages.exchanges.subheading')}</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isRefetching}
        >
          <RefreshCw className={`h-4 w-4 me-1.5 ${isRefetching ? 'animate-spin' : ''}`} />
          {t('pages.exchanges.refreshBtn')}
        </Button>
      </div>

      {isError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{t('pages.exchanges.loadError')}</span>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('pages.exchanges.colReturnNumber')}</TableHead>
                <TableHead>{t('pages.exchanges.colReplacementInvoice')}</TableHead>
                <TableHead>{t('pages.exchanges.colCustomer')}</TableHead>
                <TableHead className="text-end">{t('pages.exchanges.colReturnCredit')}</TableHead>
                <TableHead className="text-end">
                  {t('pages.exchanges.colReplacementTotal')}
                </TableHead>
                <TableHead className="text-end">{t('pages.exchanges.colNetDifference')}</TableHead>
                <TableHead>{t('pages.exchanges.colSettlement')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    {t('pages.exchanges.loading')}
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    {t('pages.exchanges.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((ex) => (
                  <TableRow key={ex.id}>
                    <TableCell className="font-mono font-medium text-primary">
                      {ex.salesReturnNumber}
                    </TableCell>
                    <TableCell className="font-mono font-medium text-emerald-600 dark:text-emerald-400">
                      {ex.replacementInvoiceNumber}
                    </TableCell>
                    <TableCell className="text-foreground">{ex.customerName}</TableCell>
                    <TableCell className="text-end text-muted-foreground">
                      {formatLocaleCurrency(ex.returnCreditAmount, 'EGP', i18nHook.language)}
                    </TableCell>
                    <TableCell className="text-end text-muted-foreground">
                      {formatLocaleCurrency(ex.replacementTotalAmount, 'EGP', i18nHook.language)}
                    </TableCell>
                    <TableCell className="text-end font-semibold text-foreground">
                      {formatLocaleCurrency(ex.netDifference, 'EGP', i18nHook.language)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(
                          `settlementDirections.${ex.settlementDirection}`,
                          ex.settlementDirection,
                        )}
                      </Badge>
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

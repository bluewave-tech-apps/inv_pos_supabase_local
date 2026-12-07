import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Receipt, PlusCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { InvoiceReceiptPreview } from '@/modules/pos/components/InvoiceReceiptPreview'
import { getPOSReceiptServerFn } from '@/modules/pos/api/pos-checkout.api'

export const Route = createFileRoute('/pos/receipt/$invoiceId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.receiptTitle'),
      description: i18nInstance.t('pos:opsSeo.receiptDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosReceiptPage,
})

function PosReceiptPage() {
  const { t } = useTranslation('pos')
  const { invoiceId } = Route.useParams()
  const queryClient = useQueryClient()

  const { data: receipt, isLoading } = useQuery({
    queryKey: ['pos-receipt', invoiceId],
    queryFn: () => getPOSReceiptServerFn({ data: { invoiceId } }),
  })

  return (
    <ScreenGuard screenKey="pos.ops.receipt">
      <div className="mx-auto max-w-6xl space-y-6 p-6 print:max-w-none print:p-0 print:m-0 print:space-y-0">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/history">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.salesHistory')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Receipt className="h-5 w-5 text-primary" />
                {t('opsRoutes.receipt.heading', {
                  number: receipt?.invoiceNumber || `#${invoiceId}`,
                })}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                {receipt && <Badge>{receipt.paymentStatus}</Badge>}
                {receipt && <Badge variant="outline">{receipt.invoiceStatus}</Badge>}
              </div>
            </div>
          </div>

          <Button size="sm" asChild>
            <Link to="/pos">
              <PlusCircle className="h-4 w-4 me-1.5" />
              {t('opsRoutes.receipt.newSale')}
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="rounded-lg border p-12 text-center text-sm text-muted-foreground">
            {t('opsRoutes.receipt.loading')}
          </div>
        ) : !receipt ? (
          <div className="rounded-lg border border-dashed p-12 text-center text-sm text-destructive">
            {t('opsRoutes.receipt.notFound', { invoiceId })}
          </div>
        ) : (
          <InvoiceReceiptPreview
            invoiceId={receipt.invoiceId}
            receiptPayload={receipt.printPayload}
            printLogs={receipt.printLogs}
            onReprinted={() =>
              queryClient.invalidateQueries({ queryKey: ['pos-receipt', invoiceId] })
            }
          />
        )}
      </div>
    </ScreenGuard>
  )
}


/**
 * Create New Sales Return Route
 * Feature: 010-transactions-management (US4: T039)
 */

import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, RotateCcw, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import i18n from '@/lib/i18n'
import { formatLocaleCurrency } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { createSalesReturnServerFn } from '@/modules/returns/api/sales-returns.api'
import {
  ReturnItemWizard,
  type ReturnWizardInvoice,
  type ReturnWizardSubmitPayload,
} from '@/modules/returns/components/ReturnItemWizard'
import { listSalesInvoicesServerFn } from '@/modules/sales/api/sales-orders.api'

type EligibleInvoice = ReturnWizardInvoice & {
  grandTotal: string | number
}

export const Route = createFileRoute('/returns/new')({
  beforeLoad: () => {
    throw redirect({ to: '/refunds/new' })
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('returns:seo.newTitle', 'Create Sales Return | Enterprise POS & Inventory'),
      description: i18n.t(
        'returns:seo.newDesc',
        'Select a posted invoice, inspect returned items, and route stock dispositions.',
      ),
    }),
  }),
  component: NewSalesReturnPage,
})

function NewSalesReturnPage() {
  const { t, i18n: i18nHook } = useTranslation('returns')
  const navigate = useNavigate()
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('')

  const { data: invoicesData } = useQuery({
    queryKey: ['return-eligible-invoices', invoiceSearch],
    queryFn: () =>
      listSalesInvoicesServerFn({
        data: {
          status: 'POSTED',
          search: invoiceSearch || undefined,
          pageSize: 25,
        },
      }),
  })

  const invoices = (invoicesData?.items || []) as EligibleInvoice[]
  const selectedInvoice =
    invoices.find((inv) => inv.id === selectedInvoiceId) || invoices[0] || null

  const createReturnMutation = useMutation({
    mutationFn: (payload: ReturnWizardSubmitPayload) =>
      createSalesReturnServerFn({
        data: {
          ...payload,
          autoPost: true,
          idempotencyKey: `SRN-UI-${Date.now()}`,
        },
      }),
    onSuccess: () => {
      toast.success(t('pages.new.submitSuccess'))
      void navigate({ to: '/returns' })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t('pages.new.submitError'))
    },
  })

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/returns">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 me-1 rtl:rotate-180" />
              {t('pages.new.backBtn')}
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <RotateCcw className="w-6 h-6 text-primary" />
              {t('pages.new.heading')}
            </h1>
            <p className="text-xs text-muted-foreground">{t('pages.new.subheading')}</p>
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('pages.new.searchPlaceholder')}
              value={invoiceSearch}
              onChange={(e) => setInvoiceSearch(e.target.value)}
              className="ps-9"
            />
          </div>

          <select
            value={selectedInvoice?.id || ''}
            onChange={(e) => setSelectedInvoiceId(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-3 text-xs min-w-[260px]"
          >
            {invoices.length === 0 && <option value="">{t('pages.new.noInvoices')}</option>}
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber} — {inv.customerName} (
                {formatLocaleCurrency(inv.grandTotal, 'EGP', i18nHook.language)})
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {selectedInvoice && (
        <ReturnItemWizard
          invoice={selectedInvoice}
          isSubmitting={createReturnMutation.isPending}
          onSubmitReturn={async (payload) => {
            await createReturnMutation.mutateAsync(payload)
          }}
        />
      )}
    </div>
  )
}

import React from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface RefundCalculationSummaryProps {
  subtotal: string
  discountAmount: string
  promotionClawbackAmount: string
  taxAmount: string
  totalAmount: string
  approvedAmount?: string
  refundedAmount?: string
  currencyCode?: string
}

export function RefundCalculationSummary({
  subtotal,
  discountAmount,
  promotionClawbackAmount,
  taxAmount,
  totalAmount,
  approvedAmount,
  refundedAmount,
  currencyCode = '',
}: RefundCalculationSummaryProps) {
  const { t } = useTranslation('refunds')

  const fmt = (val: string) =>
    `${Number(val).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })}${currencyCode ? ` ${currencyCode}` : ''}`

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">
          {t('calculation.summaryTitle', 'Financial Snapshot Breakdown')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex justify-between text-slate-600 dark:text-slate-400">
          <span>{t('fields.subtotal', 'Subtotal')}</span>
          <span className="font-mono">{fmt(subtotal)}</span>
        </div>
        <div className="flex justify-between text-slate-600 dark:text-slate-400">
          <span>{t('fields.discount', 'Pro-rated Discount')}</span>
          <span className="font-mono text-rose-600">-{fmt(discountAmount)}</span>
        </div>
        <div className="flex justify-between text-slate-600 dark:text-slate-400">
          <span>{t('fields.promotionClawback', 'Promotion Clawback')}</span>
          <span className="font-mono text-rose-600">-{fmt(promotionClawbackAmount)}</span>
        </div>
        <div className="flex justify-between text-slate-600 dark:text-slate-400">
          <span>{t('fields.tax', 'Tax Refund')}</span>
          <span className="font-mono">+{fmt(taxAmount)}</span>
        </div>
        <div className="border-t pt-2 flex justify-between font-semibold text-base">
          <span>{t('fields.totalAmount', 'Net Refundable Total')}</span>
          <span className="font-mono text-emerald-600 dark:text-emerald-400">
            {fmt(totalAmount)}
          </span>
        </div>
        {approvedAmount !== undefined && Number(approvedAmount) > 0 && (
          <div className="flex justify-between text-xs text-slate-500 pt-1">
            <span>{t('fields.approvedAmount', 'Approved Amount')}</span>
            <span className="font-mono">{fmt(approvedAmount)}</span>
          </div>
        )}
        {refundedAmount !== undefined && Number(refundedAmount) > 0 && (
          <div className="flex justify-between text-xs text-slate-500">
            <span>{t('fields.refundedAmount', 'Settled Payout Amount')}</span>
            <span className="font-mono">{fmt(refundedAmount)}</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

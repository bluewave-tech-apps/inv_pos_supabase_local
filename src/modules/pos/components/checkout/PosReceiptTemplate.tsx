/**
 * POS Thermal / Printable Receipt Template
 * Feature: 016-sales-management (T031)
 */

import React from 'react'
import { useTranslation } from 'react-i18next'
import { PosReceiptDocument } from '../receipt/PosReceiptDocument'

export interface PosReceiptLine {
  name: string
  sku?: string
  quantity: string
  unitPrice: string
  lineTotal: string
}

export interface PosReceiptTemplateProps {
  storeName: string
  invoiceNumber: string
  salesOrderNumber?: string
  cashierName: string
  postedAt: string
  lines: PosReceiptLine[]
  subtotal: string
  discountAmount: string
  taxAmount: string
  grandTotal: string
  paidAmount: string
  changeDue: string
  headerNote?: string | null
  footerNote?: string | null
}

export function PosReceiptTemplate({
  storeName,
  invoiceNumber,
  salesOrderNumber,
  cashierName,
  postedAt,
  lines,
  subtotal,
  discountAmount,
  taxAmount,
  grandTotal,
  paidAmount,
  changeDue,
  headerNote,
  footerNote,
}: PosReceiptTemplateProps) {
  const { t } = useTranslation('pos')
  return (
    <div aria-label={t('checkout.receiptTemplate.ariaLabel')}>
      <PosReceiptDocument
        paperSize="THERMAL_80MM"
        receipt={{
          receiptNumber: invoiceNumber,
          salesOrderNumber: salesOrderNumber ?? null,
          companyName: storeName,
          branchName: storeName,
          cashierName,
          terminalCode: '',
          receiptHeader: headerNote ?? null,
          receiptFooter: footerNote ?? null,
          date: postedAt,
          lines: lines.map((l) => ({
            name: l.name,
            sku: l.sku ?? '',
            qty: l.quantity,
            price: l.unitPrice,
            discount: '0',
            tax: '0',
            total: l.lineTotal,
          })),
          subtotal,
          discount: discountAmount,
          tax: taxAmount,
          total: grandTotal,
          paidAmount,
          payments: [{ method: 'PAID', amount: paidAmount }],
          changeDue,
          qrCodeData: `INV:${invoiceNumber}|TOT:${grandTotal}|DT:${postedAt}`,
        }}
      />
    </div>
  )
}

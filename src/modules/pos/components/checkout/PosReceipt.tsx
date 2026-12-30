/**
 * POS Printable Receipt Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T050
 * @module modules/pos/components/checkout/PosReceipt
 */

import React from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Printer } from 'lucide-react'
import type { POSDeliveryMethod } from '../../schemas/pos-delivery.schema'
import { PosReceiptDocument } from '../receipt/PosReceiptDocument'
import { printWithPageSize } from '../../utils/pos-print'

export interface PosReceiptData {
  companyName: string
  branchName: string
  invoiceNumber: string
  salesOrderNumber?: string
  cashierName: string
  date: string
  items: Array<{
    name: string
    qty: number | string
    price: number | string
    total: number | string
  }>
  subtotal: number | string
  tax: number | string
  deliveryFee?: number | string
  discount?: number | string
  total: number | string
  paidAmount: number | string
  changeDue: number | string
  paymentMethod: string
  deliveryMethod?: POSDeliveryMethod
  recipientName?: string
  recipientPhone?: string
  deliveryAddress?: string
  pickupVerificationCode?: string | null
  trackingNumber?: string | null
  fulfillmentStatus?: string
}

interface PosReceiptProps {
  receipt: PosReceiptData
  onPrint?: () => void
}

export const PosReceipt: React.FC<PosReceiptProps> = ({ receipt, onPrint }) => {
  const { t } = useTranslation('pos')
  const handlePrint = () => {
    if (onPrint) {
      onPrint()
      return
    }
    printWithPageSize('THERMAL_80MM', `Receipt-${receipt.invoiceNumber}`)
  }

  return (
    <div className="space-y-3">
      <PosReceiptDocument
        paperSize="THERMAL_80MM"
        receipt={{
          receiptNumber: receipt.invoiceNumber,
          salesOrderNumber: receipt.salesOrderNumber ?? null,
          companyName: receipt.companyName,
          branchName: receipt.branchName,
          cashierName: receipt.cashierName,
          terminalCode: '',
          date: receipt.date,
          lines: receipt.items.map((item) => ({
            name: item.name,
            sku: '',
            qty: String(item.qty),
            price: String(item.price),
            discount: '0',
            tax: '0',
            total: String(item.total),
          })),
          subtotal: String(receipt.subtotal),
          tax: String(receipt.tax),
          discount: String(receipt.discount ?? 0),
          total: String(receipt.total),
          paidAmount: String(receipt.paidAmount),
          payments: [
            {
              method: receipt.paymentMethod,
              amount: String(receipt.paidAmount),
            },
          ],
          changeDue: String(receipt.changeDue),
          qrCodeData: `INV:${receipt.invoiceNumber}|TOT:${receipt.total}|DT:${receipt.date}`,
        }}
        deliveryInfo={{
          deliveryMethod: receipt.deliveryMethod,
          fulfillmentStatus: receipt.fulfillmentStatus,
          pickupVerificationCode: receipt.pickupVerificationCode,
          trackingNumber: receipt.trackingNumber,
          recipientName: receipt.recipientName,
          recipientPhone: receipt.recipientPhone,
          deliveryAddress: receipt.deliveryAddress,
        }}
      />

      {onPrint && (
        <div className="max-w-[308px] mx-auto print:hidden">
          <Button size="sm" variant="outline" onClick={handlePrint} className="w-full text-xs">
            <Printer className="w-3.5 h-3.5 me-1.5" /> {t('checkout.receipt.printButton')}
          </Button>
        </div>
      )}
    </div>
  )
}

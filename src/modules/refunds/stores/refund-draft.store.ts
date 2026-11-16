import { create } from 'zustand'
import type { RefundSource, RefundType, ReturnProductCondition } from '../types/refund.types'

export interface DraftRefundLineItem {
  salesItemId?: string | null
  salesOrderLineId?: string | null
  productId: string
  variantId?: string | null
  inventoryItemId: string
  unitId: string
  productName: string
  sku?: string | null
  maxQuantity: string
  quantity: string
  unitPrice: string
  condition: ReturnProductCondition
  reasonId?: string | null
  notes?: string
}

interface RefundDraftState {
  invoiceLookupQuery: string
  salesInvoiceId: string | null
  branchId: string
  refundType: RefundType
  refundSource: RefundSource
  reasonId: string
  notes: string
  isWithoutInvoice: boolean
  hasPolicyOverride: boolean
  overrideReason: string
  lines: DraftRefundLineItem[]
  setInvoiceLookupQuery: (q: string) => void
  setBranchId: (branchId: string) => void
  setRefundType: (type: RefundType) => void
  setRefundSource: (source: RefundSource) => void
  setReasonId: (reasonId: string) => void
  setNotes: (notes: string) => void
  setIsWithoutInvoice: (v: boolean) => void
  setPolicyOverride: (applied: boolean, reason: string) => void
  setSalesInvoice: (invoiceId: string | null, branchId: string, lines: DraftRefundLineItem[]) => void
  updateLineQuantity: (key: string, quantity: string) => void
  updateLineCondition: (key: string, condition: ReturnProductCondition) => void
  reset: () => void
}

export const useRefundDraftStore = create<RefundDraftState>((set) => ({
  invoiceLookupQuery: '',
  salesInvoiceId: null,
  branchId: '',
  refundType: 'PARTIAL_REFUND',
  refundSource: 'MANAGEMENT',
  reasonId: '',
  notes: '',
  isWithoutInvoice: false,
  hasPolicyOverride: false,
  overrideReason: '',
  lines: [],
  setInvoiceLookupQuery: (invoiceLookupQuery) => set({ invoiceLookupQuery }),
  setBranchId: (branchId) => set({ branchId }),
  setRefundType: (refundType) => set({ refundType }),
  setRefundSource: (refundSource) => set({ refundSource }),
  setReasonId: (reasonId) => set({ reasonId }),
  setNotes: (notes) => set({ notes }),
  setIsWithoutInvoice: (isWithoutInvoice) => set({ isWithoutInvoice }),
  setPolicyOverride: (hasPolicyOverride, overrideReason) =>
    set({ hasPolicyOverride, overrideReason }),
  setSalesInvoice: (salesInvoiceId, branchId, lines) =>
    set({ salesInvoiceId, branchId, lines, isWithoutInvoice: false }),
  updateLineQuantity: (key, quantity) =>
    set((state) => ({
      lines: state.lines.map((l) =>
        (l.salesItemId ?? l.inventoryItemId) === key ? { ...l, quantity } : l,
      ),
    })),
  updateLineCondition: (key, condition) =>
    set((state) => ({
      lines: state.lines.map((l) =>
        (l.salesItemId ?? l.inventoryItemId) === key ? { ...l, condition } : l,
      ),
    })),
  reset: () =>
    set({
      invoiceLookupQuery: '',
      salesInvoiceId: null,
      reasonId: '',
      notes: '',
      isWithoutInvoice: false,
      hasPolicyOverride: false,
      overrideReason: '',
      lines: [],
    }),
}))

import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, CreditCard, PauseCircle, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CartLineEditor } from '@/modules/pos/components/CartLineEditor'
import { CustomerSelectorDrawer } from '@/modules/pos/components/CustomerSelectorDrawer'
import { DiscountApprovalModal } from '@/modules/pos/components/DiscountApprovalModal'
import {
  SplitPaymentWorkbench,
  type SplitPaymentRow,
} from '@/modules/pos/components/SplitPaymentWorkbench'
import {
  executePOSCheckoutServerFn,
  listPOSTerminalsServerFn,
} from '@/modules/pos/api/pos-checkout.api'
import { getAdminTerminalDetailServerFn } from '@/modules/pos/api/pos-terminals.api'
import { usePOSCartStore, type POSCartItem } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/checkout')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Checkout & Split Settlement',
      description: 'Review cart items, switch warehouses, attach customer, and complete multi-tender checkout.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCheckoutWorkbenchPage,
})

function PosCheckoutWorkbenchPage() {
  const navigate = useNavigate()
  const [customerOpen, setCustomerOpen] = useState(false)
  const [allowPartial, setAllowPartial] = useState(false)
  const [overrideTarget, setOverrideTarget] = useState<{
    item: POSCartItem
    mode: 'MANUAL_DISCOUNT' | 'PRICE_OVERRIDE'
  } | null>(null)

  const {
    selectedTerminalId,
    selectedSessionId,
    selectedWarehouseId,
    selectedRegisterSessionId,
    selectedEmployeeShiftId,
    resumedFromSuspendedCartId,
    customerId,
    customerName,
    availableStoreCredit,
    items,
    appliedCoupons,
    overrideReason,
    approvedByEmployeeId,
    clearCart,
    getTotals,
  } = usePOSCartStore()

  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-checkout'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  })

  const activeTerminal =
    terminals.find((t) => t.id === selectedTerminalId) ?? terminals[0] ?? null
  const terminalId = selectedTerminalId || activeTerminal?.id || ''
  const sessionId = selectedSessionId || activeTerminal?.activeSessionId || ''
  const defaultWarehouseId = selectedWarehouseId || activeTerminal?.defaultWarehouseId || ''

  const { data: terminalDetail } = useQuery({
    queryKey: ['pos-terminal-detail-checkout', terminalId],
    enabled: Boolean(terminalId),
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  const totals = getTotals()

  const checkoutMutation = useMutation({
    mutationFn: (payments: SplitPaymentRow[]) => {
      if (!terminalId || !sessionId) {
        throw new Error('Active POS terminal and OPEN operating session are required before checkout.')
      }
      return executePOSCheckoutServerFn({
        data: {
          posTerminalId: terminalId,
          posSessionId: sessionId,
          registerSessionId: selectedRegisterSessionId || null,
          employeeShiftId: selectedEmployeeShiftId || null,
          warehouseId: defaultWarehouseId || null,
          customerId: customerId || null,
          exchangeRate: '1.000000',
          allowPartialPayment: allowPartial,
          overrideReason: overrideReason || null,
          approvedByEmployeeId: approvedByEmployeeId || null,
          couponCodes: appliedCoupons,
          resumedFromSuspendedCartId: resumedFromSuspendedCartId || null,
          idempotencyKey: `POS-${terminalId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          items: items.map((it) => ({
            inventoryItemId: it.inventoryItemId,
            warehouseId: it.warehouseId || defaultWarehouseId || null,
            quantity: it.quantity,
            unitOfMeasureId: it.unitOfMeasureId,
            unitPrice: it.unitPrice,
            discountAmount: it.discountAmount,
            taxRatePercent: it.taxRatePercent,
            taxAmount: it.taxAmount,
            isManualPriceOverride: it.isManualPriceOverride,
            manualPriceReason: it.manualPriceReason ?? null,
            approvedByUserId: it.approvedByUserId ?? null,
            approvalId: it.approvalId ?? null,
            notes: it.notes ?? null,
          })),
          payments: payments.map((p) => ({
            paymentMethod: p.paymentMethod,
            amount: Number(p.amount).toFixed(4),
            paymentReference: p.paymentReference?.trim() || null,
          })),
        },
      })
    },
    onSuccess: (res) => {
      clearCart()
      navigate({
        to: '/pos/receipt/$invoiceId',
        params: { invoiceId: res.invoiceId },
      })
    },
  })

  const warehouseOptions =
    (terminalDetail?.warehouses ?? []).map((w) => ({
      warehouseId: w.warehouseId,
      warehouseName: w.warehouseName ?? `Warehouse #${w.warehouseId}`,
      warehouseCode: w.warehouseCode ?? undefined,
    }))

  return (
    <ScreenGuard screenKey="pos.ops.checkout">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Terminal
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <CreditCard className="h-5 w-5 text-primary" />
                POS Checkout & Settlement
              </h1>
              <p className="text-sm text-muted-foreground">
                Terminal {activeTerminal?.code || terminalId || 'Unselected'} ·{' '}
                {sessionId ? `Session #${sessionId}` : 'No OPEN session'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setCustomerOpen(true)}>
              <Users className="h-4 w-4 mr-1.5" />
              {customerName || 'Walk-in Customer'}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/hold-cart">
                <PauseCircle className="h-4 w-4 mr-1.5" />
                Hold Cart
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Cart Lines ({items.length})
              </h2>
              {resumedFromSuspendedCartId && (
                <Badge variant="secondary">Resumed Held Cart</Badge>
              )}
            </div>

            {items.length === 0 ? (
              <div className="rounded-lg border border-dashed p-10 text-center space-y-3">
                <p className="text-sm text-muted-foreground">Your cart is empty.</p>
                <div className="flex justify-center gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/pos/catalog">Browse Catalog</Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/pos/barcode">Open Scanner</Link>
                  </Button>
                </div>
              </div>
            ) : (
              items.map((item) => (
                <CartLineEditor
                  key={item.inventoryItemId}
                  item={item}
                  defaultWarehouseId={defaultWarehouseId}
                  warehouses={warehouseOptions}
                  allowDiscounts={terminalDetail?.allowDiscounts !== false}
                  onRequestOverride={(it, mode) => setOverrideTarget({ item: it, mode })}
                />
              ))
            )}
          </div>

          <div className="lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payment & Settlement</CardTitle>
              </CardHeader>
              <CardContent>
                <SplitPaymentWorkbench
                  grandTotal={totals.grandTotal}
                  customerId={customerId}
                  availableStoreCredit={availableStoreCredit}
                  allowPartialPayment={allowPartial}
                  onAllowPartialChange={setAllowPartial}
                  isSubmitting={checkoutMutation.isPending}
                  errorMessage={
                    checkoutMutation.error instanceof Error
                      ? checkoutMutation.error.message
                      : null
                  }
                  onConfirmCheckout={(payments) => checkoutMutation.mutate(payments)}
                />
              </CardContent>
            </Card>
          </div>
        </div>

        <CustomerSelectorDrawer open={customerOpen} onOpenChange={setCustomerOpen} />

        <DiscountApprovalModal
          open={Boolean(overrideTarget)}
          onOpenChange={(v) => {
            if (!v) setOverrideTarget(null)
          }}
          terminalId={terminalId}
          item={overrideTarget?.item ?? null}
          mode={overrideTarget?.mode ?? 'MANUAL_DISCOUNT'}
        />
      </div>
    </ScreenGuard>
  )
}

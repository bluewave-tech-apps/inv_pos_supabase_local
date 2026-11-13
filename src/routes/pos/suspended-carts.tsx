import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, PauseCircle, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { SuspendedCartsTable } from '@/modules/pos/components/SuspendedCartsTable'
import {
  cancelSuspendedPOSCartServerFn,
  listSuspendedPOSCartsServerFn,
  resumePOSCartServerFn,
} from '@/modules/pos/api/pos-checkout.api'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'
import type { PosSuspendedCartDto } from '@/modules/pos/types/pos.types'

export const Route = createFileRoute('/pos/suspended-carts')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Suspended POS Carts',
      description: 'Inspect, resume, or cancel held POS carts.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosSuspendedCartsPage,
})

function PosSuspendedCartsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {
    selectedTerminalId,
    clearCart,
    setResumedFromSuspendedCartId,
    setCustomer,
    addItem,
    updateItemQuantity,
    updateItemWarehouse,
  } = usePOSCartStore()

  const [busyId, setBusyId] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])

  const { data: carts = [], isLoading } = useQuery({
    queryKey: ['pos-suspended-carts', selectedTerminalId],
    queryFn: () =>
      listSuspendedPOSCartsServerFn({
        data: { terminalId: selectedTerminalId || undefined },
      }),
  })

  const handleResume = async (cart: PosSuspendedCartDto) => {
    setBusyId(cart.id)
    setWarnings([])
    try {
      const res = await resumePOSCartServerFn({ data: { cartId: cart.id } })
      clearCart()
      setResumedFromSuspendedCartId(res.cart.id)
      if (res.cart.customerId) {
        setCustomer({
          customerId: res.cart.customerId,
          customerName: res.cart.customerName || 'Customer',
        })
      }
      for (const l of res.cart.lines) {
        addItem({
          inventoryItemId: l.inventoryItemId,
          sku: l.itemCode || l.inventoryItemId,
          name: l.itemName || `Item #${l.inventoryItemId}`,
          unitOfMeasureId: l.unitOfMeasureId,
          unitSymbol: 'pc',
          unitPrice: (l.manualUnitPrice ?? 25).toFixed(4),
          availableStock: '100.0000',
        })
        updateItemQuantity(l.inventoryItemId, l.quantity.toFixed(4))
        updateItemWarehouse(l.inventoryItemId, l.warehouseId)
      }

      const insufficient = res.availabilityWarnings.filter((w) => !w.sufficient)
      if (insufficient.length > 0) {
        setWarnings(
          insufficient.map(
            (w) =>
              `Item #${w.inventoryItemId}: requested ${w.requestedQuantity}, only ${w.availableQuantity} available.`
          )
        )
      } else {
        navigate({ to: '/pos/checkout' })
      }
      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] })
    } finally {
      setBusyId(null)
    }
  }

  const handleCancel = async (cart: PosSuspendedCartDto) => {
    setBusyId(cart.id)
    try {
      await cancelSuspendedPOSCartServerFn({
        data: { cartId: cart.id, reason: 'Cancelled by cashier' },
      })
      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <ScreenGuard screenKey="pos.ops.suspended_carts">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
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
                <PauseCircle className="h-5 w-5 text-amber-500" />
                Held / Suspended Carts
              </h1>
              <p className="text-sm text-muted-foreground">
                Resume parked transactions onto your active register cart with live stock checks.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/hold-cart">Hold Current Cart</Link>
          </Button>
        </div>

        {warnings.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-1 text-xs">
            <p className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Cart resumed with stock availability warnings:
            </p>
            {warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
            <div className="pt-2">
              <Button size="sm" asChild>
                <Link to="/pos/checkout">Proceed to Checkout Workbench</Link>
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="rounded-lg border p-10 text-center text-sm text-muted-foreground">
            Loading suspended carts...
          </div>
        ) : (
          <SuspendedCartsTable
            carts={carts}
            onResume={handleResume}
            onCancel={handleCancel}
            isBusyId={busyId}
          />
        )}
      </div>
    </ScreenGuard>
  )
}


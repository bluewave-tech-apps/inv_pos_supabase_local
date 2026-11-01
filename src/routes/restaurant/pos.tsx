import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  Store,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CreditCard,
  UtensilsCrossed,
  ChefHat,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react'
import {
  usePOSCartStore,
  selectSubtotal,
  selectDiscountAmount,
  selectTaxAmount,
  selectTotal,
  selectItemCount,
  type OrderType,
} from '@/modules/restaurant/stores/pos.store'

export const Route = createFileRoute('/restaurant/pos')({
  component: RestaurantPOSPage,
})

const quickMenuItems = [
  { id: '1', name: 'Double Espresso', price: 4.5, category: 'Coffee' },
  { id: '2', name: 'Oat Milk Flat White', price: 5.25, category: 'Coffee' },
  { id: '3', name: 'Artisan Sourdough Toast', price: 6.5, category: 'Breakfast' },
  { id: '4', name: 'Eggs Benedict Supreme', price: 14.0, category: 'Breakfast' },
  { id: '5', name: 'Truffle Mushroom Burger', price: 16.5, category: 'Mains' },
  { id: '6', name: 'Hand-Cut Sea Salt Fries', price: 5.0, category: 'Sides' },
]

function RestaurantPOSPage() {
  const cart = usePOSCartStore((state) => state.cart)
  const selectedTableId = usePOSCartStore((state) => state.selectedTableId)
  const orderType = usePOSCartStore((state) => state.orderType)
  const discountPercent = usePOSCartStore((state) => state.discountPercent)
  const taxRate = usePOSCartStore((state) => state.taxRate)

  const addItem = usePOSCartStore((state) => state.addItem)
  const incrementItem = usePOSCartStore((state) => state.incrementItem)
  const decrementItem = usePOSCartStore((state) => state.decrementItem)
  const removeItem = usePOSCartStore((state) => state.removeItem)
  const setOrderType = usePOSCartStore((state) => state.setOrderType)
  const setSelectedTable = usePOSCartStore((state) => state.setSelectedTable)
  const resetOrder = usePOSCartStore((state) => state.resetOrder)
  const clearCart = usePOSCartStore((state) => state.clearCart)

  const subtotal = usePOSCartStore(selectSubtotal)
  const discountAmount = usePOSCartStore(selectDiscountAmount)
  const taxAmount = usePOSCartStore(selectTaxAmount)
  const total = usePOSCartStore(selectTotal)
  const itemCount = usePOSCartStore(selectItemCount)

  return (
    <div className="space-y-4">
      {/* POS Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-amber-400 text-slate-950 font-bold">
            <Store className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              POS Terminal &bull; Register #1
            </h1>
            <p className="text-xs text-slate-400">
              High-speed cashier order entry with transactional outbox synchronization.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/restaurant/tables"
            className="flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Floor Tables
          </Link>
          <Link
            to="/restaurant/kitchen"
            className="flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <ChefHat className="h-3.5 w-3.5 text-amber-400" />
            Kitchen KDS
          </Link>
          <Link
            to="/restaurant/menu"
            className="flex items-center gap-1.5 rounded border border-[#222d42] bg-[#161d2c] px-3 py-1.5 text-xs text-slate-300 hover:bg-[#1e2638]"
          >
            <UtensilsCrossed className="h-3.5 w-3.5" />
            Menu Editor
          </Link>
        </div>
      </div>

      {/* POS Layout: Menu Grid on Left, Cart on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Quick Item Buttons */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2">
            <AirtableBadge variant="amber" dot={false}>
              All Categories
            </AirtableBadge>
            <AirtableBadge variant="slate" dot={false}>
              Coffee
            </AirtableBadge>
            <AirtableBadge variant="slate" dot={false}>
              Breakfast
            </AirtableBadge>
            <AirtableBadge variant="slate" dot={false}>
              Mains
            </AirtableBadge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {quickMenuItems.map((item) => (
              <button
                key={item.id}
                onClick={() => addItem(item)}
                className="group flex flex-col justify-between rounded-md border border-[#222d42] bg-[#111622] p-3 text-left transition-all hover:border-amber-400/60 hover:bg-[#161d2c] active:scale-[0.98]"
              >
                <div>
                  <span className="text-[11px] text-slate-500 uppercase font-mono">
                    {item.category}
                  </span>
                  <div className="text-xs font-semibold text-white group-hover:text-amber-400 transition-colors">
                    {item.name}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-mono-numbers text-sm font-bold text-amber-400">
                    ${item.price.toFixed(2)}
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded bg-[#1e2638] text-slate-400 group-hover:bg-amber-400 group-hover:text-slate-950 transition-colors">
                    <Plus className="h-3.5 w-3.5" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Order Cart & Bill Breakdown */}
        <div className="lg:col-span-4">
          <Card className="border-[#222d42] bg-[#111622] sticky top-20">
            <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-[#222d42]">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-amber-400" />
                <CardTitle className="text-sm font-bold">Current Ticket ({itemCount})</CardTitle>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setOrderType(orderType === 'dine-in' ? 'takeout' : 'dine-in')}
                  title="Toggle Dine-in / Takeout"
                >
                  <AirtableBadge variant={orderType === 'dine-in' ? 'teal' : 'amber'} dot={true}>
                    {orderType === 'dine-in' ? (selectedTableId ?? 'Dine-In') : 'Takeout'}
                  </AirtableBadge>
                </button>
                {cart.length > 0 && (
                  <button
                    onClick={clearCart}
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                    title="Clear Cart"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-3">
              {/* Cart Items List */}
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {cart.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No items on ticket. Select items from the menu to start.
                  </div>
                ) : (
                  cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded border border-[#222d42]/60 bg-[#0b0e14] p-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 mr-2">
                        <div className="font-medium text-white truncate">{item.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          ${item.price.toFixed(2)} each
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center rounded border border-[#222d42] bg-[#161d2c]">
                          <button
                            onClick={() => decrementItem(item.id)}
                            className="px-1.5 py-0.5 text-slate-400 hover:text-amber-400 transition-colors"
                            title="Decrement"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-5 text-center font-mono font-bold text-white text-[11px]">
                            {item.qty}
                          </span>
                          <button
                            onClick={() => incrementItem(item.id)}
                            className="px-1.5 py-0.5 text-slate-400 hover:text-amber-400 transition-colors"
                            title="Increment"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="font-mono-numbers font-bold text-white min-w-14 text-right">
                          ${(item.price * item.qty).toFixed(2)}
                        </span>
                        <button
                          onClick={() => removeItem(item.id)}
                          className="text-slate-500 hover:text-rose-400 transition-colors ml-1"
                          title="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Price Breakdown */}
              <div className="space-y-1.5 border-t border-[#222d42] pt-3 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span className="font-mono-numbers">${subtotal.toFixed(2)}</span>
                </div>
                {discountPercent > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount ({discountPercent}%)</span>
                    <span className="font-mono-numbers">-${discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-400">
                  <span>Tax ({(taxRate * 100).toFixed(1)}%)</span>
                  <span className="font-mono-numbers">${taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-[#222d42] pt-2 text-sm font-bold text-white">
                  <span>Total Amount</span>
                  <span className="font-mono-numbers text-amber-400">
                    ${total.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Tender & Complete Order Action */}
              <Button
                disabled={cart.length === 0}
                className="w-full flex items-center justify-center gap-2 h-10 text-sm"
              >
                <CreditCard className="h-4 w-4" />
                Charge ${total.toFixed(2)}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

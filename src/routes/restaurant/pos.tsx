import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  Store,
  ShoppingCart,
  Trash2,
  Plus,
  CreditCard,
  UtensilsCrossed,
  ChefHat,
  LayoutGrid,
} from 'lucide-react'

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
  const [cart, setCart] = useState<{ id: string; name: string; price: number; qty: number }[]>([
    { id: '1', name: 'Double Espresso', price: 4.5, qty: 2 },
    { id: '5', name: 'Truffle Mushroom Burger', price: 16.5, qty: 1 },
  ])

  const subtotal = cart.reduce((acc, item) => acc + item.price * item.qty, 0)
  const tax = subtotal * 0.085
  const total = subtotal + tax

  const addToCart = (item: (typeof quickMenuItems)[0]) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id)
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, qty: i.qty + 1 } : i))
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, qty: 1 }]
    })
  }

  const removeFromCart = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id))
  }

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
                onClick={() => addToCart(item)}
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
                <CardTitle className="text-sm font-bold">Current Ticket</CardTitle>
              </div>
              <AirtableBadge variant="teal" dot={true}>
                Table #04
              </AirtableBadge>
            </CardHeader>
            <CardContent className="space-y-4 pt-3">
              {/* Cart Items List */}
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded border border-[#222d42]/60 bg-[#0b0e14] p-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-white">{item.name}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {item.qty} &times; ${item.price.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-numbers font-bold text-white">
                        ${(item.price * item.qty).toFixed(2)}
                      </span>
                      <button
                        onClick={() => removeFromCart(item.id)}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Price Breakdown */}
              <div className="space-y-1.5 border-t border-[#222d42] pt-3 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal</span>
                  <span className="font-mono-numbers">${subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Tax (8.5%)</span>
                  <span className="font-mono-numbers">${tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-[#222d42] pt-2 text-sm font-bold text-white">
                  <span>Total Amount</span>
                  <span className="font-mono-numbers text-amber-400">
                    ${total.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Tender & Complete Order Action */}
              <Button className="w-full flex items-center justify-center gap-2 h-10 text-sm">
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

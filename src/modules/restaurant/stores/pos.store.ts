import { create } from 'zustand'
import { devtools, persist } from 'zustand/middleware'
import { safeJSONStorage } from '@/lib/storage/safeStorage'

export interface POSCartItem {
  id: string
  name: string
  price: number
  qty: number
  category?: string
  notes?: string
}

export type OrderType = 'dine-in' | 'takeout' | 'delivery'

export interface POSCartState {
  cart: POSCartItem[]
  selectedTableId: string | null
  orderType: OrderType
  customerName: string
  discountPercent: number
  taxRate: number

  // Actions
  addItem: (item: Omit<POSCartItem, 'qty'> & { qty?: number }) => void
  updateQuantity: (id: string, qty: number) => void
  incrementItem: (id: string) => void
  decrementItem: (id: string) => void
  removeItem: (id: string) => void
  setSelectedTable: (tableId: string | null) => void
  setOrderType: (orderType: OrderType) => void
  setCustomerName: (name: string) => void
  setDiscountPercent: (percent: number) => void
  setTaxRate: (rate: number) => void
  clearCart: () => void
  resetOrder: () => void
}

const DEFAULT_TAX_RATE = 0.085

export const usePOSCartStore = create<POSCartState>()(
  devtools(
    persist(
      (set, get) => ({
        cart: [
          { id: '1', name: 'Double Espresso', price: 4.5, qty: 2, category: 'Coffee' },
          { id: '5', name: 'Truffle Mushroom Burger', price: 16.5, qty: 1, category: 'Mains' },
        ],
        selectedTableId: 'T-04',
        orderType: 'dine-in',
        customerName: '',
        discountPercent: 0,
        taxRate: DEFAULT_TAX_RATE,

        addItem: (item) =>
          set(
            (state) => {
              const existingIndex = state.cart.findIndex((i) => i.id === item.id)
              const addQty = item.qty ?? 1
              if (existingIndex > -1) {
                const nextCart = [...state.cart]
                nextCart[existingIndex] = {
                  ...nextCart[existingIndex],
                  qty: nextCart[existingIndex].qty + addQty,
                }
                return { cart: nextCart }
              }
              return {
                cart: [
                  ...state.cart,
                  {
                    id: item.id,
                    name: item.name,
                    price: item.price,
                    qty: addQty,
                    category: item.category,
                    notes: item.notes,
                  },
                ],
              }
            },
            false,
            'pos/addItem',
          ),

        updateQuantity: (id, qty) =>
          set(
            (state) => {
              if (qty <= 0) {
                return { cart: state.cart.filter((i) => i.id !== id) }
              }
              return {
                cart: state.cart.map((i) => (i.id === id ? { ...i, qty } : i)),
              }
            },
            false,
            'pos/updateQuantity',
          ),

        incrementItem: (id) =>
          set(
            (state) => ({
              cart: state.cart.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i)),
            }),
            false,
            'pos/incrementItem',
          ),

        decrementItem: (id) =>
          set(
            (state) => {
              const existing = state.cart.find((i) => i.id === id)
              if (!existing) return state
              if (existing.qty <= 1) {
                return { cart: state.cart.filter((i) => i.id !== id) }
              }
              return {
                cart: state.cart.map((i) => (i.id === id ? { ...i, qty: i.qty - 1 } : i)),
              }
            },
            false,
            'pos/decrementItem',
          ),

        removeItem: (id) =>
          set(
            (state) => ({
              cart: state.cart.filter((i) => i.id !== id),
            }),
            false,
            'pos/removeItem',
          ),

        setSelectedTable: (tableId) =>
          set({ selectedTableId: tableId }, false, 'pos/setSelectedTable'),

        setOrderType: (orderType) =>
          set({ orderType }, false, 'pos/setOrderType'),

        setCustomerName: (customerName) =>
          set({ customerName }, false, 'pos/setCustomerName'),

        setDiscountPercent: (percent) =>
          set(
            { discountPercent: Math.max(0, Math.min(100, percent)) },
            false,
            'pos/setDiscountPercent',
          ),

        setTaxRate: (rate) =>
          set({ taxRate: Math.max(0, rate) }, false, 'pos/setTaxRate'),

        clearCart: () =>
          set({ cart: [] }, false, 'pos/clearCart'),

        resetOrder: () =>
          set(
            {
              cart: [],
              selectedTableId: null,
              orderType: 'dine-in',
              customerName: '',
              discountPercent: 0,
              taxRate: DEFAULT_TAX_RATE,
            },
            false,
            'pos/resetOrder',
          ),
      }),
      {
        name: 'app_pos_cart_v1',
        storage: safeJSONStorage,
      },
    ),
    { name: 'POSCartStore', enabled: import.meta.env.DEV },
  ),
)

// Selectors for calculated derived values
export const selectSubtotal = (state: POSCartState): number =>
  state.cart.reduce((acc, item) => acc + item.price * item.qty, 0)

export const selectDiscountAmount = (state: POSCartState): number => {
  const subtotal = selectSubtotal(state)
  return subtotal * (state.discountPercent / 100)
}

export const selectTaxAmount = (state: POSCartState): number => {
  const subtotal = selectSubtotal(state)
  const discount = selectDiscountAmount(state)
  return (subtotal - discount) * state.taxRate
}

export const selectTotal = (state: POSCartState): number => {
  const subtotal = selectSubtotal(state)
  const discount = selectDiscountAmount(state)
  const tax = selectTaxAmount(state)
  return subtotal - discount + tax
}

export const selectItemCount = (state: POSCartState): number =>
  state.cart.reduce((acc, item) => acc + item.qty, 0)

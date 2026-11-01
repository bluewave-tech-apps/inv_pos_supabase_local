import { describe, it, expect, beforeEach } from 'vitest'
import {
  usePOSCartStore,
  selectSubtotal,
  selectDiscountAmount,
  selectTaxAmount,
  selectTotal,
  selectItemCount,
} from '@/modules/restaurant/stores/pos.store'

describe('Restaurant POS Cart Store (usePOSCartStore)', () => {
  beforeEach(() => {
    usePOSCartStore.getState().resetOrder()
  })

  it('should start with an empty order after reset', () => {
    const state = usePOSCartStore.getState()
    expect(state.cart).toEqual([])
    expect(state.selectedTableId).toBeNull()
    expect(state.orderType).toBe('dine-in')
    expect(state.discountPercent).toBe(0)
    expect(selectTotal(state)).toBe(0)
    expect(selectItemCount(state)).toBe(0)
  })

  it('should add items and increment quantity when adding the same item', () => {
    const store = usePOSCartStore.getState()
    store.addItem({ id: 'item-1', name: 'Espresso', price: 4.0, category: 'Coffee' })

    let state = usePOSCartStore.getState()
    expect(state.cart).toHaveLength(1)
    expect(state.cart[0].qty).toBe(1)
    expect(selectSubtotal(state)).toBe(4.0)

    // Add again
    store.addItem({ id: 'item-1', name: 'Espresso', price: 4.0 })
    state = usePOSCartStore.getState()
    expect(state.cart).toHaveLength(1)
    expect(state.cart[0].qty).toBe(2)
    expect(selectSubtotal(state)).toBe(8.0)
    expect(selectItemCount(state)).toBe(2)
  })

  it('should increment and decrement item quantities correctly', () => {
    const store = usePOSCartStore.getState()
    store.addItem({ id: 'item-1', name: 'Espresso', price: 4.0, qty: 2 })

    store.incrementItem('item-1')
    expect(usePOSCartStore.getState().cart[0].qty).toBe(3)

    store.decrementItem('item-1')
    expect(usePOSCartStore.getState().cart[0].qty).toBe(2)

    store.decrementItem('item-1')
    expect(usePOSCartStore.getState().cart[0].qty).toBe(1)

    // Decrementing when qty is 1 should remove the item
    store.decrementItem('item-1')
    expect(usePOSCartStore.getState().cart).toHaveLength(0)
  })

  it('should remove item by id', () => {
    const store = usePOSCartStore.getState()
    store.addItem({ id: 'item-1', name: 'Espresso', price: 4.0 })
    store.addItem({ id: 'item-2', name: 'Croissant', price: 3.5 })

    expect(usePOSCartStore.getState().cart).toHaveLength(2)
    store.removeItem('item-1')
    const state = usePOSCartStore.getState()
    expect(state.cart).toHaveLength(1)
    expect(state.cart[0].id).toBe('item-2')
  })

  it('should update quantity or remove if quantity is zero or negative', () => {
    const store = usePOSCartStore.getState()
    store.addItem({ id: 'item-1', name: 'Espresso', price: 4.0 })

    store.updateQuantity('item-1', 5)
    expect(usePOSCartStore.getState().cart[0].qty).toBe(5)

    store.updateQuantity('item-1', 0)
    expect(usePOSCartStore.getState().cart).toHaveLength(0)
  })

  it('should calculate discounts, taxes, and totals with mathematical precision', () => {
    const store = usePOSCartStore.getState()
    store.addItem({ id: 'item-1', name: 'Burger', price: 20.0, qty: 2 }) // $40.00
    store.addItem({ id: 'item-2', name: 'Drink', price: 10.0, qty: 1 }) // $10.00
    store.setTaxRate(0.1) // 10% tax

    let state = usePOSCartStore.getState()
    expect(selectSubtotal(state)).toBe(50.0)
    expect(selectDiscountAmount(state)).toBe(0)
    expect(selectTaxAmount(state)).toBe(5.0)
    expect(selectTotal(state)).toBe(55.0)

    // Apply 20% discount: $50 * 0.2 = $10 discount -> $40 subtotal-after-discount -> $4 tax -> $44 total
    store.setDiscountPercent(20)
    state = usePOSCartStore.getState()
    expect(selectSubtotal(state)).toBe(50.0)
    expect(selectDiscountAmount(state)).toBe(10.0)
    expect(selectTaxAmount(state)).toBe(4.0)
    expect(selectTotal(state)).toBe(44.0)
  })

  it('should manage order metadata (table, orderType, customerName)', () => {
    const store = usePOSCartStore.getState()
    store.setSelectedTable('T-12')
    store.setOrderType('takeout')
    store.setCustomerName('Sarah Connor')

    const state = usePOSCartStore.getState()
    expect(state.selectedTableId).toBe('T-12')
    expect(state.orderType).toBe('takeout')
    expect(state.customerName).toBe('Sarah Connor')

    store.clearCart()
    expect(usePOSCartStore.getState().cart).toEqual([])
    expect(usePOSCartStore.getState().selectedTableId).toBe('T-12') // Table stays on clearCart
  })
})

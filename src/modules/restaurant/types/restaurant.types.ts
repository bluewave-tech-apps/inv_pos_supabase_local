export interface RestaurantTableEntity {
  id: string
  tableNumber: string
  capacity: number
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING'
  locationZone: string
}

export interface POSOrderItem {
  productId: string
  name: string
  quantity: number
  unitPrice: number
  subtotal: number
}

export interface POSOrderEntity {
  id: string
  orderNumber: string
  tableId?: string | null
  status: 'PENDING' | 'PREPARING' | 'READY' | 'SERVED' | 'COMPLETED' | 'CANCELLED'
  paymentStatus: 'UNPAID' | 'PAID' | 'REFUNDED'
  totalAmount: number
  createdAt: string
  items: POSOrderItem[]
}

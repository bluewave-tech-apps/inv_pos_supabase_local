export interface DomainEvent<TPayload = unknown> {
  id: string
  eventType: string
  aggregateType: string
  aggregateId: string
  timestamp: string
  payload: TPayload
}

export type OrderPlacedPayload = {
  orderId: string
  orderNumber: string
  storeId: string
  tableId?: string | null
  totalAmount: number
  itemCount: number
}

export type OrderStatusChangedPayload = {
  orderId: string
  orderNumber: string
  storeId: string
  previousStatus: string
  newStatus: string
}

export type StockDeductedPayload = {
  productId: string
  sku: string
  quantity: number
  remainingStock: number
  storeId: string
  reason: string
}

export type TableStatusChangedPayload = {
  tableId: string
  tableNumber: string
  storeId: string
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING'
}

export type CalendarEventScheduledPayload = {
  eventId: string
  storeId: string
  title: string
  start: string
  end: string
  eventType: 'MEETING' | 'STAFF_SHIFT' | 'RESERVATION' | 'MAINTENANCE' | 'OTHER'
}

export type AppDomainEvent =
  | DomainEvent<OrderPlacedPayload> & { eventType: 'order.placed' }
  | DomainEvent<OrderStatusChangedPayload> & { eventType: 'order.status_changed' }
  | DomainEvent<StockDeductedPayload> & { eventType: 'inventory.stock_deducted' }
  | DomainEvent<TableStatusChangedPayload> & { eventType: 'restaurant.table_status_changed' }
  | DomainEvent<CalendarEventScheduledPayload> & { eventType: 'calendar.event_scheduled' }

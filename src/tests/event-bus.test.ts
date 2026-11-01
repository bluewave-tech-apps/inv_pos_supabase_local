import { describe, it, expect } from 'vitest'
import { TypedEventBus } from '@/lib/events/event-bus'
import { AppDomainEvent } from '@/lib/events/domain-events'

describe('TypedEventBus', () => {
  it('should publish and receive domain events correctly', async () => {
    const bus = new TypedEventBus()
    const received: (AppDomainEvent & { eventType: 'order.placed' })[] = []

    bus.subscribe('order.placed', (event) => {
      received.push(event as AppDomainEvent & { eventType: 'order.placed' })
    })

    const sampleEvent: AppDomainEvent = {
      id: 'evt-test-1',
      eventType: 'order.placed',
      aggregateType: 'Order',
      aggregateId: 'ord-123',
      timestamp: new Date().toISOString(),
      payload: {
        orderId: 'ord-123',
        orderNumber: 'ORD-999',
        storeId: 'store-1',
        totalAmount: 45.5,
        itemCount: 2,
      },
    }

    await bus.publish(sampleEvent)

    expect(received.length).toBe(1)
    expect(received[0].aggregateId).toBe('ord-123')
    expect(received[0].payload.totalAmount).toBe(45.5)
  })

  it('should support wildcard listener', async () => {
    const bus = new TypedEventBus()
    let wildcardCount = 0

    bus.subscribe('*', () => {
      wildcardCount++
    })

    const sampleEvent: AppDomainEvent = {
      id: 'evt-test-2',
      eventType: 'inventory.stock_deducted',
      aggregateType: 'Product',
      aggregateId: 'prod-1',
      timestamp: new Date().toISOString(),
      payload: {
        productId: 'prod-1',
        sku: 'BEV-001',
        quantity: 1,
        remainingStock: 99,
        storeId: 'store-1',
        reason: 'sale',
      },
    }

    await bus.publish(sampleEvent)

    expect(wildcardCount).toBe(1)
  })
})

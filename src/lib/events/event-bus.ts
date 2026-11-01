import { AppDomainEvent, DomainEvent } from './domain-events'

export type EventHandler<T extends DomainEvent = DomainEvent> = (
  event: T,
) => Promise<void> | void

export class TypedEventBus {
  private handlers: Map<string, Set<EventHandler<any>>> = new Map()

  subscribe<T extends AppDomainEvent>(
    eventType: T['eventType'] | '*',
    handler: EventHandler<T>,
  ): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set())
    }

    this.handlers.get(eventType)!.add(handler)

    // Unsubscribe callback
    return () => {
      this.handlers.get(eventType)?.delete(handler)
    }
  }

  async publish<T extends AppDomainEvent>(event: T): Promise<void> {
    const specificHandlers = this.handlers.get(event.eventType) || new Set()
    const wildcardHandlers = this.handlers.get('*') || new Set()

    const allHandlers = [...specificHandlers, ...wildcardHandlers]

    await Promise.allSettled(
      allHandlers.map(async (handler) => {
        try {
          await handler(event)
        } catch (error) {
          console.error(
            `[EventBus] Error executing handler for event ${event.eventType}:`,
            error,
          )
        }
      }),
    )
  }
}

// Global Singleton for in-process EDA
const globalForEventBus = globalThis as unknown as {
  eventBus?: TypedEventBus
}

export const eventBus = globalForEventBus.eventBus ?? new TypedEventBus()

if (process.env.NODE_ENV !== 'production') {
  globalForEventBus.eventBus = eventBus
}

export default eventBus

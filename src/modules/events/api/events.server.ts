import { createServerFn } from '@tanstack/react-start'
import { prisma } from '@/lib/db/prisma'
import { calendarEventSchema } from '../schemas/events.schema'
import { stageEventInOutbox } from '@/lib/events/outbox'
import { OperationsCalendarEvent } from '../types/events.types'

/**
 * Server function: Fetch calendar events
 */
export const getCalendarEventsServerFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<OperationsCalendarEvent[]> => {
    const events = await prisma.calendarEvent.findMany({
      orderBy: { start: 'asc' },
      take: 100,
    })

    return events.map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      start: e.start.toISOString(),
      end: e.end.toISOString(),
      allDay: e.allDay,
      eventType: e.eventType as OperationsCalendarEvent['eventType'],
      status: e.status,
    }))
  })

/**
 * Server function: Create an event and stage EDA Outbox event
 */
export const createCalendarEventServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => calendarEventSchema.parse(data))
  .handler(async ({ data }) => {
    return prisma.$transaction(async (tx) => {
      let store = await tx.store.findFirst()
      if (!store) {
        const branch = await tx.branch.findFirstOrThrow()
        const currency = await tx.currency.findFirstOrThrow()
        store = await tx.store.create({
          data: {
            name: 'Operations Central',
            storeCode: 'OPS-01',
            branchId: branch.id,
            currencyId: currency.id,
          },
        })
      }

      const event = await tx.calendarEvent.create({
        data: {
          storeId: store.id,
          title: data.title,
          description: data.description,
          start: new Date(data.start),
          end: new Date(data.end),
          allDay: data.allDay,
          eventType: data.eventType,
          status: data.status,
        },
      })

      // Stage Transactional Outbox Event
      await stageEventInOutbox(
        {
          id: crypto.randomUUID(),
          eventType: 'calendar.event_scheduled',
          aggregateType: 'CalendarEvent',
          aggregateId: event.id,
          timestamp: new Date().toISOString(),
          payload: {
            eventId: event.id,
            storeId: store.id,
            title: event.title,
            start: event.start.toISOString(),
            end: event.end.toISOString(),
            eventType: event.eventType,
          },
        },
        tx,
      )

      return { success: true, event }
    })
  })

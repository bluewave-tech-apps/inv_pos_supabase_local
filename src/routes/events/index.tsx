import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  FullCalendarWrapper,
  CalendarEventItem,
} from '@/components/calendar/FullCalendarWrapper'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { CalendarDays, Plus, Clock, Users } from 'lucide-react'

export const Route = createFileRoute('/events/')({
  component: EventsCalendarPage,
})

const starterCalendarEvents: CalendarEventItem[] = [
  {
    id: 'evt-1',
    title: 'Morning Shift Briefing & Cash Register Opening',
    start: new Date(new Date().setHours(7, 30, 0, 0)).toISOString(),
    end: new Date(new Date().setHours(8, 0, 0, 0)).toISOString(),
    backgroundColor: '#3b82f6',
    borderColor: '#2563eb',
    extendedProps: {
      eventType: 'STAFF_SHIFT',
      description: 'Review expected table bookings and daily specials.',
    },
  },
  {
    id: 'evt-2',
    title: 'Supplier Delivery: Atlas Coffee Roasters',
    start: new Date(new Date().setHours(10, 0, 0, 0)).toISOString(),
    end: new Date(new Date().setHours(11, 0, 0, 0)).toISOString(),
    backgroundColor: '#f59e0b',
    borderColor: '#d97706',
    extendedProps: {
      eventType: 'MAINTENANCE',
      description: 'Accept 50kg roasted beans and sign invoice.',
    },
  },
  {
    id: 'evt-3',
    title: 'VIP Banquet Reservation - Table #06 (8 Guests)',
    start: new Date(new Date().setHours(18, 30, 0, 0)).toISOString(),
    end: new Date(new Date().setHours(21, 0, 0, 0)).toISOString(),
    backgroundColor: '#8b5cf6',
    borderColor: '#7c3aed',
    extendedProps: {
      eventType: 'RESERVATION',
      description: 'Pre-set 5-course tasting menu with pairing.',
    },
  },
  {
    id: 'evt-4',
    title: 'Weekly Management & Stock Audit Sync',
    start: new Date(Date.now() + 86400000).toISOString(),
    allDay: true,
    backgroundColor: '#10b981',
    borderColor: '#059669',
    extendedProps: {
      eventType: 'MEETING',
      description: 'Review variance reports and reorder schedules.',
    },
  },
]

function EventsCalendarPage() {
  const [events, setEvents] = useState<CalendarEventItem[]>(starterCalendarEvents)

  const handleDateClick = (arg: { dateStr: string }) => {
    const title = prompt('Enter new event / shift title:')
    if (title) {
      const newEvent: CalendarEventItem = {
        id: `evt-${Date.now()}`,
        title,
        start: arg.dateStr,
        allDay: true,
        backgroundColor: '#f59e0b',
        borderColor: '#d97706',
      }
      setEvents((prev) => [...prev, newEvent])
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-amber-400 text-slate-950 font-bold">
            <CalendarDays className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              Operations Calendar &amp; Scheduling
            </h1>
            <p className="text-xs text-slate-400">
              Staff shifts, restaurant reservations, supplier deliveries, and executive meetings.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={() => {
              const title = prompt('Enter event title:')
              if (title) {
                setEvents((prev) => [
                  ...prev,
                  {
                    id: `evt-${Date.now()}`,
                    title,
                    start: new Date().toISOString(),
                    backgroundColor: '#f59e0b',
                    borderColor: '#d97706',
                  },
                ])
              }
            }}
            className="flex items-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Schedule Event
          </Button>
        </div>
      </div>

      {/* Category Pills Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#222d42] bg-[#111622] p-2.5">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider mr-1">
          Event Filters:
        </span>
        <AirtableBadge variant="blue" dot={true}>
          Staff Shifts
        </AirtableBadge>
        <AirtableBadge variant="purple" dot={true}>
          Table Reservations
        </AirtableBadge>
        <AirtableBadge variant="amber" dot={true}>
          Deliveries &amp; Maintenance
        </AirtableBadge>
        <AirtableBadge variant="emerald" dot={true}>
          Internal Meetings
        </AirtableBadge>
      </div>

      {/* FullCalendar Component */}
      <FullCalendarWrapper
        events={events}
        onDateClick={handleDateClick}
        onEventClick={(info) => {
          alert(`Event: ${info.event.title}\nStarts: ${info.event.start?.toLocaleString()}`)
        }}
      />
    </div>
  )
}

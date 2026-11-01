import React, { useRef } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import '@/styles/calendar.css'

export interface CalendarEventItem {
  id: string
  title: string
  start: string | Date
  end?: string | Date
  allDay?: boolean
  backgroundColor?: string
  borderColor?: string
  textColor?: string
  extendedProps?: {
    eventType?: 'MEETING' | 'STAFF_SHIFT' | 'RESERVATION' | 'MAINTENANCE' | 'OTHER'
    description?: string
    status?: string
    tableNumber?: string
  }
}

interface FullCalendarWrapperProps {
  events: CalendarEventItem[]
  onDateClick?: (arg: { date: Date; dateStr: string; allDay: boolean }) => void
  onEventClick?: (arg: { event: any }) => void
  onEventDrop?: (arg: { event: any }) => void
  initialView?: 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek'
  editable?: boolean
  selectable?: boolean
}

export const FullCalendarWrapper: React.FC<FullCalendarWrapperProps> = ({
  events,
  onDateClick,
  onEventClick,
  onEventDrop,
  initialView = 'dayGridMonth',
  editable = true,
  selectable = true,
}) => {
  const calendarRef = useRef<FullCalendar | null>(null)

  return (
    <div className="full-calendar-container rounded-md border border-[#222d42] bg-[#111622] p-4 text-slate-100 shadow-sm">
      <FullCalendar
        ref={calendarRef}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
        initialView={initialView}
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek',
        }}
        events={events}
        editable={editable}
        selectable={selectable}
        selectMirror={true}
        dayMaxEvents={true}
        weekends={true}
        dateClick={onDateClick}
        eventClick={onEventClick}
        eventDrop={onEventDrop}
        height="auto"
        aspectRatio={1.6}
        slotMinTime="06:00:00"
        slotMaxTime="23:59:59"
      />
    </div>
  )
}

export default FullCalendarWrapper

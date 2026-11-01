export interface OperationsCalendarEvent {
  id: string
  title: string
  description?: string | null
  start: string
  end: string
  allDay: boolean
  eventType: 'MEETING' | 'STAFF_SHIFT' | 'RESERVATION' | 'MAINTENANCE' | 'OTHER'
  status: string
}

import { z } from 'zod'

export const calendarEventSchema = z.object({
  title: z.string().min(1, 'Event title is required'),
  description: z.string().optional(),
  start: z.string().datetime(),
  end: z.string().datetime(),
  allDay: z.boolean().default(false),
  eventType: z
    .enum(['MEETING', 'STAFF_SHIFT', 'RESERVATION', 'MAINTENANCE', 'OTHER'])
    .default('MEETING'),
  status: z.string().default('CONFIRMED'),
})

export type CalendarEventInput = z.infer<typeof calendarEventSchema>

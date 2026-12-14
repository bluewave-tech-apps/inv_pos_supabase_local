import { z } from 'zod'

export const systemSettingsSchema = z.object({
  storeName: z.string().trim().min(1, 'Store name is required').max(120),
  taxRate: z.number().min(0).max(100),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
    .default('EGP'),
  receiptHeader: z.string().trim().max(500).optional(),
  autoCloseRegister: z.boolean().default(false),
})

export type SystemSettingsInput = z.infer<typeof systemSettingsSchema>

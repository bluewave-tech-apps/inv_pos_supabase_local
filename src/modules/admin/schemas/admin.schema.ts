import { z } from 'zod'

export const systemSettingsSchema = z.object({
  storeName: z.string().min(1, 'Store name is required'),
  taxRate: z.number().min(0).max(100),
  currency: z.string().default('USD'),
  receiptHeader: z.string().optional(),
  autoCloseRegister: z.boolean().default(false),
})

export type SystemSettingsInput = z.infer<typeof systemSettingsSchema>

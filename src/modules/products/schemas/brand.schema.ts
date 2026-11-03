import { z } from 'zod'

export const CreateBrandInputSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  nameAr: z.string().max(150).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  logoUrl: z.string().url().max(500).or(z.literal('')).optional().nullable(),
  website: z.string().url().max(255).or(z.literal('')).optional().nullable(),
  isActive: z.boolean().optional().default(true),
})

export type CreateBrandInput = z.input<typeof CreateBrandInputSchema>
export type CreateBrandOutput = z.output<typeof CreateBrandInputSchema>

export const UpdateBrandInputSchema = CreateBrandInputSchema.partial().extend({
  id: z.string().regex(/^\d+$/),
})

export type UpdateBrandInput = z.input<typeof UpdateBrandInputSchema>
export type UpdateBrandOutput = z.output<typeof UpdateBrandInputSchema>

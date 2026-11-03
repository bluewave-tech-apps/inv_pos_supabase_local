import { z } from 'zod'

export const CreateCategoryInputSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  nameAr: z.string().max(150).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  parentCategoryId: z.string().regex(/^\d+$/).optional().nullable(),
  imageUrl: z.string().url().max(500).or(z.literal('')).optional().nullable(),
  sortOrder: z.number().int().optional().default(0),
  isActive: z.boolean().optional().default(true),
})

export type CreateCategoryInput = z.input<typeof CreateCategoryInputSchema>
export type CreateCategoryOutput = z.output<typeof CreateCategoryInputSchema>

export const UpdateCategoryInputSchema = CreateCategoryInputSchema.partial().extend({
  id: z.string().regex(/^\d+$/),
})

export type UpdateCategoryInput = z.input<typeof UpdateCategoryInputSchema>
export type UpdateCategoryOutput = z.output<typeof UpdateCategoryInputSchema>

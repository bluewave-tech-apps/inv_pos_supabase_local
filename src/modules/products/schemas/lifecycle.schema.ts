import { z } from 'zod'

export const submitForApprovalSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  notes: z.string().max(500).optional(),
})
export type SubmitForApprovalInput = z.infer<typeof submitForApprovalSchema>

export const approveProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  notes: z.string().max(500).optional(),
})
export type ApproveProductInput = z.infer<typeof approveProductSchema>

export const rejectProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  reason: z.string().min(5, 'Rejection reason must be at least 5 characters').max(500),
})
export type RejectProductInput = z.infer<typeof rejectProductSchema>

export const activateProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  notes: z.string().max(500).optional(),
})
export type ActivateProductInput = z.infer<typeof activateProductSchema>

export const deactivateProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  reason: z.string().max(500).optional(),
})
export type DeactivateProductInput = z.infer<typeof deactivateProductSchema>

export const archiveProductSchema = z.object({
  productId: z.string().regex(/^\d+$/),
  reason: z.string().max(500).optional(),
})
export type ArchiveProductInput = z.infer<typeof archiveProductSchema>


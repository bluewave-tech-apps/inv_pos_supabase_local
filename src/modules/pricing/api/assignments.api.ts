/**
 * Scope Assignments API Server Functions
 * Feature: 012-price-list-engine
 * @module modules/pricing/api/assignments.api
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  CreateAssignmentRequestSchema,
  UpdateAssignmentRequestSchema,
  CheckAssignmentConflictRequestSchema,
  ScopeTypeEnum,
} from '../schemas/assignment.schema'
import { PriceListAssignmentService } from '../services/price-list-assignment.service'

export const listAssignmentsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      priceListId: z.string().optional(),
      scopeType: ScopeTypeEnum.optional(),
      targetId: z.string().optional(),
      isActive: z.boolean().optional(),
    })
  )
  .handler(async ({ data }) => {
    return await PriceListAssignmentService.listAssignments(data)
  })

export const createAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreateAssignmentRequestSchema.extend({
      actorEmployeeId: z.string().optional().nullable(),
    })
  )
  .handler(async ({ data }) => {
    const { actorEmployeeId, ...input } = data
    return await PriceListAssignmentService.createAssignment(input, actorEmployeeId)
  })

export const updateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      data: UpdateAssignmentRequestSchema,
    })
  )
  .handler(async ({ data }) => {
    return await PriceListAssignmentService.updateAssignment(data.id, data.data)
  })

export const deactivateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await PriceListAssignmentService.deactivateAssignment(data.id)
    return { success: true }
  })

export const checkAssignmentConflictServerFn = createServerFn({ method: 'POST' })
  .validator(CheckAssignmentConflictRequestSchema)
  .handler(async ({ data }) => {
    return await PriceListAssignmentService.checkAssignmentConflict(data)
  })

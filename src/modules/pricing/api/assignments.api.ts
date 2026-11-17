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
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.assignment.view')
    return await PriceListAssignmentService.listAssignments(data)
  })

export const createAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(
    CreateAssignmentRequestSchema.and(
      z.object({
        actorEmployeeId: z.string().optional().nullable(),
      })
    )
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission('products.price_list.assign')
    const { actorEmployeeId: _ignored, ...input } = data
    return await PriceListAssignmentService.createAssignment(input, auth.employeeId)
  })

export const updateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      data: UpdateAssignmentRequestSchema,
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.assign')
    return await PriceListAssignmentService.updateAssignment(data.id, data.data)
  })

export const deactivateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission('products.price_list.assign')
    await PriceListAssignmentService.deactivateAssignment(data.id)
    return { success: true }
  })

export const checkAssignmentConflictServerFn = createServerFn({ method: 'POST' })
  .validator(CheckAssignmentConflictRequestSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    await requirePricingPermission([
      'products.price_list.assign',
      'products.price_list.assignment.view',
    ])
    return await PriceListAssignmentService.checkAssignmentConflict(data)
  })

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
    const auth = await requirePricingPermission('products.price_list.assignment.view')
    return await PriceListAssignmentService.listAssignments({
      ...data,
      companyId: auth.companyId,
    })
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
    const { requirePricingPermission, assertPriceListOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.assign')
    const { actorEmployeeId: _ignored, ...input } = data
    await assertPriceListOwnedByCompany(input.priceListId, auth.companyId)
    return await PriceListAssignmentService.createAssignment(
      { ...input, companyId: auth.companyId },
      auth.employeeId
    )
  })

export const updateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.string().min(1),
      data: UpdateAssignmentRequestSchema,
    })
  )
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceAssignmentOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.assign')
    await assertPriceAssignmentOwnedByCompany(data.id, auth.companyId)
    return await PriceListAssignmentService.updateAssignment(data.id, data.data)
  })

export const deactivateAssignmentServerFn = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requirePricingPermission, assertPriceAssignmentOwnedByCompany } = await import(
      '../utils/pricing-auth.server'
    )
    const auth = await requirePricingPermission('products.price_list.assign')
    await assertPriceAssignmentOwnedByCompany(data.id, auth.companyId)
    await PriceListAssignmentService.deactivateAssignment(data.id)
    return { success: true }
  })

export const checkAssignmentConflictServerFn = createServerFn({ method: 'POST' })
  .validator(CheckAssignmentConflictRequestSchema)
  .handler(async ({ data }) => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.price_list.assign',
      'products.price_list.assignment.view',
    ])
    return await PriceListAssignmentService.checkAssignmentConflict({
      ...data,
      companyId: auth.companyId,
    })
  })

export interface AssignmentTargetOptionDTO {
  value: string
  label: string
  subLabel?: string
  badge?: string
}

export const listAssignmentTargetsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().min(1),
      scopeType: ScopeTypeEnum,
      search: z.string().optional(),
    })
  )
  .handler(async ({ data }): Promise<AssignmentTargetOptionDTO[]> => {
    const { requirePricingPermission } = await import('../utils/pricing-auth.server')
    const auth = await requirePricingPermission([
      'products.price_list.assign',
      'products.price_list.assignment.view',
    ])

    const { prisma } = await import('@/lib/db/prisma')
    const companyIdBigInt = BigInt(auth.companyId)
    const search = data.search?.trim()

    switch (data.scopeType) {
      case 'CUSTOMER': {
        const customers = await prisma.customer.findMany({
          where: {
            companyId: companyIdBigInt,
            isActive: true,
            deletedAt: null,
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { customerCode: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, customerCode: true, phone: true, email: true },
          orderBy: { name: 'asc' },
          take: 100,
        })
        return customers.map((c) => ({
          value: c.id.toString(),
          label: c.name,
          subLabel: c.phone || c.email || undefined,
          badge: c.customerCode,
        }))
      }

      case 'CUSTOMER_GROUP': {
        const groups = await prisma.customerGroup.findMany({
          where: {
            companyId: companyIdBigInt,
            isActive: true,
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { code: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, code: true },
          orderBy: { name: 'asc' },
          take: 100,
        })
        return groups.map((g) => ({
          value: g.id.toString(),
          label: g.name,
          badge: g.code,
        }))
      }

      case 'POS_TERMINAL': {
        const terminals = await prisma.posTerminal.findMany({
          where: {
            companyId: companyIdBigInt,
            isActive: true,
            deletedAt: null,
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { terminalCode: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, terminalCode: true, terminalType: true },
          orderBy: { name: 'asc' },
          take: 100,
        })
        return terminals.map((t) => ({
          value: t.id,
          label: t.name,
          subLabel: t.terminalType,
          badge: t.terminalCode,
        }))
      }

      case 'STORE': {
        const stores = await prisma.store.findMany({
          where: {
            branch: { companyId: companyIdBigInt },
            isActive: true,
            deletedAt: null,
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { storeCode: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, storeCode: true, storeType: true },
          orderBy: { name: 'asc' },
          take: 100,
        })
        return stores.map((s) => ({
          value: s.id,
          label: s.name,
          subLabel: s.storeType,
          badge: s.storeCode,
        }))
      }

      case 'BRANCH': {
        const branches = await prisma.branch.findMany({
          where: {
            companyId: companyIdBigInt,
            isActive: true,
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { branchCode: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, branchCode: true },
          orderBy: { name: 'asc' },
          take: 100,
        })
        return branches.map((b) => ({
          value: b.id.toString(),
          label: b.name,
          badge: b.branchCode,
        }))
      }

      case 'SALES_CHANNEL': {
        const channels = await prisma.salesChannel.findMany({
          where: {
            companyId: companyIdBigInt,
            status: { not: 'ARCHIVED' },
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { code: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, code: true, status: true },
          orderBy: { name: 'asc' },
          take: 100,
        })
        return channels.map((ch) => ({
          value: ch.id,
          label: ch.name,
          subLabel: ch.status,
          badge: ch.code,
        }))
      }

      case 'COMPANY':
      default:
        return []
    }
  })

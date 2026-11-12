/**
 * Vitest: Multi-Level Scope Assignments & Hierarchical Specificity Resolution
 * User Story: US3
 * Feature: 012-price-list-engine
 */

import { describe, it, expect } from 'vitest'
import {
  CreateAssignmentRequestSchema,
  ScopeTypeEnum,
} from '@/modules/pricing/schemas/assignment.schema'
import { ScopeSpecificityResolver } from '@/modules/pricing/services/scope-specificity-resolver.service'
import { SPECIFICITY_RANKS } from '@/modules/pricing/types/pricing.types'
import type { PriceListAssignmentDTO } from '@/modules/pricing/types/pricing.types'

describe('User Story 3: Scope Specificity Hierarchy & Conflict Interception', () => {
  it('should enforce strict Specificity Hierarchy constants', () => {
    expect(SPECIFICITY_RANKS.CUSTOMER).toBe(700)
    expect(SPECIFICITY_RANKS.CUSTOMER_GROUP).toBe(600)
    expect(SPECIFICITY_RANKS.POS_TERMINAL).toBe(500)
    expect(SPECIFICITY_RANKS.STORE).toBe(400)
    expect(SPECIFICITY_RANKS.BRANCH).toBe(300)
    expect(SPECIFICITY_RANKS.SALES_CHANNEL).toBe(200)
    expect(SPECIFICITY_RANKS.COMPANY).toBe(100)

    expect(SPECIFICITY_RANKS.CUSTOMER).toBeGreaterThan(SPECIFICITY_RANKS.CUSTOMER_GROUP)
    expect(SPECIFICITY_RANKS.CUSTOMER_GROUP).toBeGreaterThan(SPECIFICITY_RANKS.POS_TERMINAL)
    expect(SPECIFICITY_RANKS.POS_TERMINAL).toBeGreaterThan(SPECIFICITY_RANKS.STORE)
    expect(SPECIFICITY_RANKS.STORE).toBeGreaterThan(SPECIFICITY_RANKS.BRANCH)
    expect(SPECIFICITY_RANKS.BRANCH).toBeGreaterThan(SPECIFICITY_RANKS.SALES_CHANNEL)
    expect(SPECIFICITY_RANKS.SALES_CHANNEL).toBeGreaterThan(SPECIFICITY_RANKS.COMPANY)
  })

  it('should validate CreateAssignmentRequestSchema constraints', () => {
    const validFrom = new Date('2026-01-01T00:00:00Z').toISOString()
    const validTo = new Date('2026-12-31T23:59:59Z').toISOString()

    // Valid COMPANY scope (targetId must be null)
    const validCompany = CreateAssignmentRequestSchema.safeParse({
      companyId: '1',
      priceListId: '10',
      scopeType: 'COMPANY',
      targetId: null,
      priority: 1,
      validFrom,
      validTo,
    })
    expect(validCompany.success).toBe(true)

    // Invalid COMPANY scope (cannot have targetId)
    const invalidCompany = CreateAssignmentRequestSchema.safeParse({
      companyId: '1',
      priceListId: '10',
      scopeType: 'COMPANY',
      targetId: 'STORE-12',
      priority: 1,
      validFrom,
    })
    expect(invalidCompany.success).toBe(false)

    // Valid CUSTOMER scope (targetId required)
    const validCustomer = CreateAssignmentRequestSchema.safeParse({
      companyId: '1',
      priceListId: '10',
      scopeType: 'CUSTOMER',
      targetId: 'CUST-88',
      priority: 5,
      validFrom,
    })
    expect(validCustomer.success).toBe(true)

    // Invalid CUSTOMER scope (missing targetId)
    const invalidCustomer = CreateAssignmentRequestSchema.safeParse({
      companyId: '1',
      priceListId: '10',
      scopeType: 'CUSTOMER',
      priority: 5,
      validFrom,
    })
    expect(invalidCustomer.success).toBe(false)

    // Invalid date range (validTo < validFrom)
    const invalidDates = CreateAssignmentRequestSchema.safeParse({
      companyId: '1',
      priceListId: '10',
      scopeType: 'STORE',
      targetId: 'STORE-1',
      priority: 1,
      validFrom: '2026-06-01T00:00:00Z',
      validTo: '2026-01-01T00:00:00Z',
    })
    expect(invalidDates.success).toBe(false)
  })

  it('should resolve highest specificity scope over general scopes', () => {
    const now = '2026-06-15T12:00:00Z'
    const assignments: PriceListAssignmentDTO[] = [
      {
        id: '1',
        companyId: '1',
        priceListId: '100',
        priceListCode: 'COMPANY-DEF',
        scopeType: 'COMPANY',
        targetId: null,
        specificityRank: 100,
        priority: 10,
        validFrom: '2026-01-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '2',
        companyId: '1',
        priceListId: '200',
        priceListCode: 'BRANCH-CAIRO',
        scopeType: 'BRANCH',
        targetId: 'BRANCH-1',
        specificityRank: 300,
        priority: 1,
        validFrom: '2026-01-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '3',
        companyId: '1',
        priceListId: '300',
        priceListCode: 'VIP-CUSTOMER',
        scopeType: 'CUSTOMER',
        targetId: 'CUST-99',
        specificityRank: 700,
        priority: 1,
        validFrom: '2026-01-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]

    const resolution = ScopeSpecificityResolver.resolveAssignment(assignments, now)
    expect(resolution.status).toBe('RESOLVED')
    expect(resolution.assignment?.id).toBe('3') // CUSTOMER (700) wins over BRANCH (300) and COMPANY (100)
    expect(resolution.assignment?.priceListCode).toBe('VIP-CUSTOMER')
  })

  it('should use priority as tie-breaker within identical specificity', () => {
    const now = '2026-06-15T12:00:00Z'
    const assignments: PriceListAssignmentDTO[] = [
      {
        id: '10',
        companyId: '1',
        priceListId: '501',
        priceListCode: 'GROUP-TIER-1',
        scopeType: 'CUSTOMER_GROUP',
        targetId: 'GROUP-WHOLESALE',
        specificityRank: 600,
        priority: 5,
        validFrom: '2026-01-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '11',
        companyId: '1',
        priceListId: '502',
        priceListCode: 'GROUP-TIER-2',
        scopeType: 'CUSTOMER_GROUP',
        targetId: 'GROUP-VIP',
        specificityRank: 600,
        priority: 10, // Higher priority wins!
        validFrom: '2026-01-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]

    const resolution = ScopeSpecificityResolver.resolveAssignment(assignments, now)
    expect(resolution.status).toBe('RESOLVED')
    expect(resolution.assignment?.id).toBe('11')
    expect(resolution.assignment?.priceListCode).toBe('GROUP-TIER-2')
  })

  it('should intercept CONFLICT when assignments tie in specificity AND priority', () => {
    const now = '2026-06-15T12:00:00Z'
    const tiedAssignments: PriceListAssignmentDTO[] = [
      {
        id: '20',
        companyId: '1',
        priceListId: '601',
        priceListCode: 'PROMO-SUMMER',
        scopeType: 'STORE',
        targetId: 'STORE-1',
        specificityRank: 400,
        priority: 1, // Tied!
        validFrom: '2026-06-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '21',
        companyId: '1',
        priceListId: '602',
        priceListCode: 'STORE-STANDARD',
        scopeType: 'STORE',
        targetId: 'STORE-1',
        specificityRank: 400,
        priority: 1, // Tied!
        validFrom: '2026-06-01T00:00:00Z',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]

    const resolution = ScopeSpecificityResolver.resolveAssignment(tiedAssignments, now)
    expect(resolution.status).toBe('CONFLICT')
    expect(resolution.assignment).toBeNull()
    expect(resolution.conflictingAssignments?.length).toBe(2)
  })
})

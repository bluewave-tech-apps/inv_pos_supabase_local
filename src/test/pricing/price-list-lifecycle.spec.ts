/**
 * Vitest: Price List Master Definition, Versioning & Immutable Publishing Lifecycle
 * User Story: US1
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  CreatePriceListRequestSchema,
  CreateVersionRequestSchema,
  SubmitVersionRequestSchema,
  ApproveVersionRequestSchema,
  RejectVersionRequestSchema,
  PublishVersionRequestSchema,
} from '@/modules/pricing/schemas/price-list.schema'
import { PriceListService } from '@/modules/pricing/services/price-list.service'
import { PriceListVersionService } from '@/modules/pricing/services/price-list-version.service'
import { prisma } from '@/lib/db/prisma'

describe('User Story 1: Price List Master Definition & Versioning Lifecycle', () => {
  it('should validate CreatePriceListRequestSchema correctly', () => {
    // Valid request
    const valid = CreatePriceListRequestSchema.safeParse({
      companyId: '1',
      code: 'RETAIL_2026',
      name: 'Retail Selling Prices 2026',
      description: 'Standard retail store prices',
      type: 'RETAIL',
      allowManualOverride: true,
      currencyId: '1',
      initialEffectiveFrom: new Date().toISOString(),
    })
    expect(valid.success).toBe(true)

    // Invalid lowercase code
    const invalidCode = CreatePriceListRequestSchema.safeParse({
      companyId: '1',
      code: 'retail-2026-lowercase',
      name: 'Retail',
      type: 'RETAIL',
      currencyId: '1',
    })
    expect(invalidCode.success).toBe(false)

    // Invalid short name
    const invalidName = CreatePriceListRequestSchema.safeParse({
      companyId: '1',
      code: 'RETAIL',
      name: 'R',
      type: 'RETAIL',
      currencyId: '1',
    })
    expect(invalidName.success).toBe(false)
  })

  it('should validate version submission, approval, rejection, and publishing schemas', () => {
    // Submit with short notes should fail
    const submitInvalid = SubmitVersionRequestSchema.safeParse({
      versionId: '10',
      notes: 'ok',
    })
    expect(submitInvalid.success).toBe(false)

    // Submit with valid notes
    const submitValid = SubmitVersionRequestSchema.safeParse({
      versionId: '10',
      notes: 'Ready for commercial manager review',
    })
    expect(submitValid.success).toBe(true)

    // Reject without reason should fail
    const rejectInvalid = RejectVersionRequestSchema.safeParse({
      versionId: '10',
      rejectionReason: 'no',
    })
    expect(rejectInvalid.success).toBe(false)

    // Reject with reason
    const rejectValid = RejectVersionRequestSchema.safeParse({
      versionId: '10',
      rejectionReason: 'Markup on electronics is too low. Please revise.',
    })
    expect(rejectValid.success).toBe(true)

    // Publish
    const publishValid = PublishVersionRequestSchema.safeParse({
      versionId: '10',
      forceOverrideWarnings: false,
    })
    expect(publishValid.success).toBe(true)
  })

  it('should execute version lifecycle state transitions correctly', async () => {
    // Simulate lifecycle state machine logic
    const states = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'RETIRED']
    
    // Valid transitions
    expect(PriceListVersionService.isValidTransition('DRAFT', 'PENDING_APPROVAL')).toBe(true)
    expect(PriceListVersionService.isValidTransition('DRAFT', 'PUBLISHED')).toBe(true) // Direct publish allowed when approval disabled
    expect(PriceListVersionService.isValidTransition('PENDING_APPROVAL', 'APPROVED')).toBe(true)
    expect(PriceListVersionService.isValidTransition('PENDING_APPROVAL', 'DRAFT')).toBe(true) // Rejection returns to DRAFT
    expect(PriceListVersionService.isValidTransition('APPROVED', 'PUBLISHED')).toBe(true)
    expect(PriceListVersionService.isValidTransition('PUBLISHED', 'RETIRED')).toBe(true)

    // Prohibited transitions
    expect(PriceListVersionService.isValidTransition('PUBLISHED', 'DRAFT')).toBe(false) // Immutable!
    expect(PriceListVersionService.isValidTransition('PUBLISHED', 'PENDING_APPROVAL')).toBe(false)
    expect(PriceListVersionService.isValidTransition('RETIRED', 'PUBLISHED')).toBe(false)
    expect(PriceListVersionService.isValidTransition('RETIRED', 'DRAFT')).toBe(false)
  })

  it('should verify published version immutability check', () => {
    // Verifies helper function detecting published/retired version status
    expect(PriceListVersionService.isVersionImmutable('PUBLISHED')).toBe(true)
    expect(PriceListVersionService.isVersionImmutable('RETIRED')).toBe(true)
    expect(PriceListVersionService.isVersionImmutable('DRAFT')).toBe(false)
    expect(PriceListVersionService.isVersionImmutable('PENDING_APPROVAL')).toBe(false)
    expect(PriceListVersionService.isVersionImmutable('APPROVED')).toBe(false)
  })
})

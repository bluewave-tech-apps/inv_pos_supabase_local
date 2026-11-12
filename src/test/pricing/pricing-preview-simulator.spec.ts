/**
 * Vitest: Pricing Preview Simulator & Diagnostics Tests (User Story 7)
 * Feature: 012-price-list-engine
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { PricingPreviewService } from '@/modules/pricing/services/pricing-preview.service'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'
import type {
  PricingResolutionContext,
  PriceListAssignmentDTO,
  PricingResolutionResult,
} from '@/modules/pricing/types/pricing.types'

describe('User Story 7: Pricing Simulator & Version Diff Diagnostics', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('T063-1: should generate step-by-step diagnostic traces during pricing simulation', async () => {
    const mockAssignment: PriceListAssignmentDTO = {
      id: '1',
      companyId: '1',
      priceListId: '10',
      priceListCode: 'GOLD_VIP',
      priceListName: 'Gold VIP Members',
      scopeType: 'CUSTOMER',
      specificityRank: 700,
      priority: 1,
      validFrom: '2026-01-01T00:00:00Z',
      isActive: true,
      createdAt: '',
      updatedAt: '',
    }

    const mockRes: PricingResolutionResult = {
      status: 'RESOLVED',
      finalUnitPrice: '80.0000',
      priceListId: '10',
      priceListCode: 'GOLD_VIP',
      priceListName: 'Gold VIP Members',
      priceListVersionId: '101',
      priceSource: 'VARIANT',
      taxInclusive: false,
      snapshot: {
        snapshotVersion: 1,
        resolvedAt: '2026-01-01T00:00:00Z',
        companyId: '1',
        productId: '5',
        productVariantId: '10',
        unitOfMeasureId: '1',
        requestedQuantity: '1.0000',
        pricingQuantity: '1.0000',
        effectivePriceListId: '10',
        effectivePriceListCode: 'GOLD_VIP',
        effectiveVersionId: '101',
        currencyId: '1',
        currencyCode: 'EGP',
        baseUnitPrice: '80.0000',
        tierApplied: null,
        finalUnitPrice: '80.0000',
        appliedScope: {
          scopeType: 'CUSTOMER',
          scopeEntityId: '100',
          specificityRank: 700,
          priority: 1,
        },
        ruleSummary: 'Resolved via GOLD_VIP',
      },
    }

    vi.spyOn(PriceListAssignmentService, 'getCandidateAssignmentsForContext').mockResolvedValue([
      mockAssignment,
    ])
    vi.spyOn(PricingResolutionService, 'resolvePrice').mockResolvedValue(mockRes)

    const context: PricingResolutionContext = {
      companyId: '1',
      productId: '5',
      productVariantId: '10',
      unitOfMeasureId: '1',
      quantity: '1.0000',
      customerId: '100',
    }

    const sim = await PricingPreviewService.simulatePricing(context)

    expect(sim.resolutionResult.status).toBe('RESOLVED')
    expect(sim.resolutionResult.finalUnitPrice).toBe('80.0000')
    expect(sim.diagnosticSteps.length).toBeGreaterThanOrEqual(4)

    // Verify diagnostic steps
    const stepNames = sim.diagnosticSteps.map((s) => s.stepName)
    expect(stepNames).toContain('Scope Specificity Resolution')
    expect(stepNames).toContain('Version Selection')
    expect(stepNames).toContain('Item Price Resolution')

    // Verify candidate assignment evaluation
    expect(sim.evaluatedCandidateAssignments.length).toBe(1)
    expect(sim.evaluatedCandidateAssignments[0].selected).toBe(true)
    expect(sim.evaluatedCandidateAssignments[0].specificityRank).toBe(700)
    expect(sim.executionDurationMs).toBeGreaterThanOrEqual(0)
  })

  it('T063-2: should compare two price list versions side-by-side with variances', async () => {
    const mockVersionA = {
      id: BigInt(1),
      versionNumber: 1,
      items: [
        {
          productId: BigInt(10),
          productVariantId: null,
          unitPrice: new Decimal('100.0000'),
          product: { name: 'Item Alpha' },
          productVariant: null,
        },
        {
          productId: BigInt(20),
          productVariantId: null,
          unitPrice: new Decimal('50.0000'),
          product: { name: 'Item Beta' },
          productVariant: null,
        },
      ],
    }

    const mockVersionB = {
      id: BigInt(2),
      versionNumber: 2,
      items: [
        {
          productId: BigInt(10),
          productVariantId: null,
          unitPrice: new Decimal('120.0000'), // Modified: +20%
          product: { name: 'Item Alpha' },
          productVariant: null,
        },
        {
          productId: BigInt(30),
          productVariantId: null,
          unitPrice: new Decimal('75.0000'), // Added
          product: { name: 'Item Gamma' },
          productVariant: null,
        },
      ],
    }

    const p = prisma as any
    vi.spyOn(p.priceListVersion, 'findUnique')
      .mockResolvedValueOnce(mockVersionA)
      .mockResolvedValueOnce(mockVersionB)

    const diff = await PricingPreviewService.compareVersions({
      versionAId: '1',
      versionBId: '2',
    })

    expect(diff.versionANumber).toBe(1)
    expect(diff.versionBNumber).toBe(2)
    expect(diff.itemsDiff.length).toBe(3)

    const modified = diff.itemsDiff.find((i) => i.productId === '10')
    expect(modified?.changeType).toBe('MODIFIED')
    expect(modified?.oldUnitPrice).toBe('100.0000')
    expect(modified?.newUnitPrice).toBe('120.0000')
    expect(modified?.priceDiff).toBe('20.0000')
    expect(modified?.percentChange).toBe('20.00')

    const removed = diff.itemsDiff.find((i) => i.productId === '20')
    expect(removed?.changeType).toBe('REMOVED')

    const added = diff.itemsDiff.find((i) => i.productId === '30')
    expect(added?.changeType).toBe('ADDED')
  })
})

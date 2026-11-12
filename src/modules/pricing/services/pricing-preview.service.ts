/**
 * Pricing Preview & Diagnostic Simulation Service
 * Feature: 012-price-list-engine (US7: T064)
 *
 * Provides deep step-by-step diagnostic traces of the pricing engine resolution logic
 * and enables side-by-side comparison between price list versions.
 */

import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { PriceListAssignmentService } from './price-list-assignment.service'
import { ScopeSpecificityResolver } from './scope-specificity-resolver.service'
import { VersionSelectorService } from './version-selector.service'
import { ItemPriceResolverService } from './item-price-resolver.service'
import { QuantityTierEvaluatorService } from './quantity-tier-evaluator.service'
import { PricingSnapshotService } from './pricing-snapshot.service'
import { PricingResolutionService } from './pricing-resolution.service'
import type {
  PricingResolutionContext,
  PricingResolutionResult,
} from '../types/pricing.types'

export interface PricingDiagnosticStep {
  stepNumber: number
  stepName: string
  status: 'PASSED' | 'SKIPPED' | 'FAILED' | 'INFO'
  description: string
  details?: Record<string, unknown>
}

export interface CandidateAssignmentDiagnostic {
  priceListId: string
  priceListCode: string
  priceListName: string
  scopeType: string
  specificityRank: number
  priority: number
  selected: boolean
  rejectionReason?: string
}

export interface PricingSimulationResult {
  resolutionResult: PricingResolutionResult
  diagnosticSteps: PricingDiagnosticStep[]
  evaluatedCandidateAssignments: CandidateAssignmentDiagnostic[]
  executionDurationMs: number
}

export interface VersionItemDiff {
  productId: string
  productVariantId: string | null
  productName: string
  variantName: string | null
  oldUnitPrice: string | null
  newUnitPrice: string | null
  priceDiff: string | null
  percentChange: string | null
  changeType: 'ADDED' | 'REMOVED' | 'MODIFIED' | 'UNCHANGED'
}

export interface VersionComparisonResult {
  versionAId: string
  versionANumber: number
  versionBId: string
  versionBNumber: number
  totalItemsA: number
  totalItemsB: number
  itemsDiff: VersionItemDiff[]
}

export class PricingPreviewService {
  /**
   * Run full step-by-step diagnostic pricing simulation
   */
  public static async simulatePricing(
    context: PricingResolutionContext
  ): Promise<PricingSimulationResult> {
    const startTime = performance.now()
    const diagnosticSteps: PricingDiagnosticStep[] = []
    const evaluatedAssignments: CandidateAssignmentDiagnostic[] = []

    // 1. Initial manual override check
    if (context.allowManualOverride && context.manualPrice) {
      diagnosticSteps.push({
        stepNumber: 1,
        stepName: 'Manual Override Check',
        status: 'PASSED',
        description: `Manual override authorized ($${context.manualPrice}). Reason: ${context.manualPriceReason || 'Not specified'}`,
        details: { manualPrice: context.manualPrice, reason: context.manualPriceReason },
      })
    }

    // 2. Candidate assignments matching
    diagnosticSteps.push({
      stepNumber: 2,
      stepName: 'Scope Specificity Matching',
      status: 'INFO',
      description: 'Evaluating candidate price list assignments matching transaction context.',
    })

    const candidateAssignments = await PriceListAssignmentService.getCandidateAssignmentsForContext(context)

    if (candidateAssignments.length === 0) {
      diagnosticSteps.push({
        stepNumber: 2,
        stepName: 'Scope Specificity Matching',
        status: 'FAILED',
        description: 'No active price list assignments found matching customer, channel, or store.',
      })
    }

    const specificityMatch = ScopeSpecificityResolver.resolveAssignment(
      candidateAssignments,
      context.transactionTimestamp
    )

    for (const c of candidateAssignments) {
      const isWinner = specificityMatch.assignment?.id === c.id
      evaluatedAssignments.push({
        priceListId: c.priceListId,
        priceListCode: c.priceListCode,
        priceListName: c.priceListName,
        scopeType: c.scopeType,
        specificityRank: c.specificityRank,
        priority: c.priority,
        selected: isWinner,
        rejectionReason: isWinner ? undefined : 'Superseded by higher specificity or priority',
      })
    }

    if (specificityMatch.status === 'CONFLICT') {
      diagnosticSteps.push({
        stepNumber: 2,
        stepName: 'Scope Conflict Interception',
        status: 'FAILED',
        description: `Conflict: multiple price lists share identical specificity rank and priority.`,
        details: { conflictingAssignments: specificityMatch.conflictingAssignments },
      })
    } else if (specificityMatch.assignment) {
      diagnosticSteps.push({
        stepNumber: 2,
        stepName: 'Scope Specificity Resolution',
        status: 'PASSED',
        description: `Selected Price List ${specificityMatch.assignment.priceListCode} (Scope: ${specificityMatch.assignment.scopeType}, Rank: ${specificityMatch.assignment.specificityRank}, Priority: ${specificityMatch.assignment.priority})`,
        details: { winner: specificityMatch.assignment },
      })
    }

    // 3. Resolve authoritative pricing
    const resolution = await PricingResolutionService.resolvePrice(context)

    // 4. Record Version & Tier diagnostic steps
    if (resolution.status === 'RESOLVED') {
      diagnosticSteps.push({
        stepNumber: 3,
        stepName: 'Version Selection',
        status: 'PASSED',
        description: `Effective published version #${resolution.priceListVersionId} selected for transaction timestamp.`,
        details: { versionId: resolution.priceListVersionId },
      })

      diagnosticSteps.push({
        stepNumber: 4,
        stepName: 'Item Price Resolution',
        status: 'PASSED',
        description: `Price resolved via ${resolution.priceSource} ($${resolution.snapshot?.baseUnitPrice}).`,
        details: { priceSource: resolution.priceSource, basePrice: resolution.snapshot?.baseUnitPrice },
      })

      if (resolution.snapshot?.tierApplied) {
        diagnosticSteps.push({
          stepNumber: 5,
          stepName: 'Volume Tier Evaluation',
          status: 'PASSED',
          description: `Matched volume tier (Min Qty: ${resolution.snapshot.tierApplied.minQuantity}). Unit price discounted to $${resolution.finalUnitPrice}.`,
          details: { tier: resolution.snapshot.tierApplied },
        })
      } else {
        diagnosticSteps.push({
          stepNumber: 5,
          stepName: 'Volume Tier Evaluation',
          status: 'SKIPPED',
          description: 'No quantity tier applies to the requested volume.',
        })
      }
    } else {
      diagnosticSteps.push({
        stepNumber: 3,
        stepName: 'Price Resolution',
        status: 'FAILED',
        description: `Resolution status: ${resolution.status}. ${resolution.conflictDetails?.message || 'Item price could not be resolved.'}`,
      })
    }

    const elapsed = performance.now() - startTime

    return {
      resolutionResult: resolution,
      diagnosticSteps,
      evaluatedCandidateAssignments: evaluatedAssignments,
      executionDurationMs: Number(elapsed.toFixed(2)),
    }
  }

  /**
   * Compare two versions of a price list side-by-side
   */
  public static async compareVersions(params: {
    versionAId: string
    versionBId: string
  }): Promise<VersionComparisonResult> {
    const p = prisma as any

    const [versionA, versionB] = await Promise.all([
      p.priceListVersion.findUnique({
        where: { id: BigInt(params.versionAId) },
        include: {
          items: {
            include: {
              product: true,
              productVariant: true,
            },
          },
        },
      }),
      p.priceListVersion.findUnique({
        where: { id: BigInt(params.versionBId) },
        include: {
          items: {
            include: {
              product: true,
              productVariant: true,
            },
          },
        },
      }),
    ])

    if (!versionA || !versionB) {
      throw new Error('One or both specified price list versions could not be found.')
    }

    const itemsAMap = new Map<string, any>()
    for (const it of versionA.items) {
      const key = `${it.productId.toString()}_${it.productVariantId ? it.productVariantId.toString() : 'base'}`
      itemsAMap.set(key, it)
    }

    const itemsBMap = new Map<string, any>()
    for (const it of versionB.items) {
      const key = `${it.productId.toString()}_${it.productVariantId ? it.productVariantId.toString() : 'base'}`
      itemsBMap.set(key, it)
    }

    const allKeys = new Set([...itemsAMap.keys(), ...itemsBMap.keys()])
    const itemsDiff: VersionItemDiff[] = []

    for (const key of allKeys) {
      const itemA = itemsAMap.get(key)
      const itemB = itemsBMap.get(key)

      const refItem = itemB || itemA
      const productName = refItem?.product?.name || `Product #${refItem?.productId}`
      const variantName = refItem?.productVariant?.variantName || null

      if (itemA && !itemB) {
        itemsDiff.push({
          productId: itemA.productId.toString(),
          productVariantId: itemA.productVariantId ? itemA.productVariantId.toString() : null,
          productName,
          variantName,
          oldUnitPrice: itemA.unitPrice.toString(),
          newUnitPrice: null,
          priceDiff: null,
          percentChange: null,
          changeType: 'REMOVED',
        })
      } else if (!itemA && itemB) {
        itemsDiff.push({
          productId: itemB.productId.toString(),
          productVariantId: itemB.productVariantId ? itemB.productVariantId.toString() : null,
          productName,
          variantName,
          oldUnitPrice: null,
          newUnitPrice: itemB.unitPrice.toString(),
          priceDiff: null,
          percentChange: null,
          changeType: 'ADDED',
        })
      } else if (itemA && itemB) {
        const priceA = new Decimal(itemA.unitPrice.toString())
        const priceB = new Decimal(itemB.unitPrice.toString())
        const diff = priceB.minus(priceA)

        let changeType: 'MODIFIED' | 'UNCHANGED' = 'UNCHANGED'
        let pctChange: string | null = '0.00'

        if (!diff.isZero()) {
          changeType = 'MODIFIED'
          pctChange = priceA.isZero()
            ? '0.00'
            : diff.dividedBy(priceA).times(100).toFixed(2)
        }

        itemsDiff.push({
          productId: itemB.productId.toString(),
          productVariantId: itemB.productVariantId ? itemB.productVariantId.toString() : null,
          productName,
          variantName,
          oldUnitPrice: priceA.toFixed(4),
          newUnitPrice: priceB.toFixed(4),
          priceDiff: diff.toFixed(4),
          percentChange: pctChange,
          changeType,
        })
      }
    }

    return {
      versionAId: params.versionAId,
      versionANumber: versionA.versionNumber,
      versionBId: params.versionBId,
      versionBNumber: versionB.versionNumber,
      totalItemsA: versionA.items.length,
      totalItemsB: versionB.items.length,
      itemsDiff,
    }
  }
}

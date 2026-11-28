/**
 * Price List Version Lifecycle Management Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/price-list-version.service
 */

import { prisma } from '@/lib/db/prisma'
import { PricingAuditService } from './pricing-audit.service'
import { validateQuantityTiersContinuity } from '../utils/pricing-math'
import type {
  PriceListVersionDTO,
  VersionStatus,
} from '../types/pricing.types'
import type {
  CreateVersionInput,
  UpdateDraftVersionInput,
  SubmitVersionInput,
  ApproveVersionInput,
  RejectVersionInput,
  PublishVersionInput,
} from '../schemas/price-list.schema'

export class PriceListVersionService {
  /**
   * Determine if a status transition is permitted according to state machine
   */
  static isValidTransition(from: VersionStatus, to: VersionStatus): boolean {
    const validMap: Record<VersionStatus, VersionStatus[]> = {
      DRAFT: ['PENDING_APPROVAL', 'PUBLISHED'], // Direct publish permitted when approval workflow bypassed
      PENDING_APPROVAL: ['APPROVED', 'DRAFT'], // DRAFT on rejection
      APPROVED: ['PUBLISHED', 'DRAFT'],
      PUBLISHED: ['RETIRED'],
      RETIRED: [],
    }

    return validMap[from]?.includes(to) ?? false
  }

  /**
   * Check if a version is immutable (cannot modify items or tiers)
   */
  static isVersionImmutable(status: VersionStatus): boolean {
    return status === 'PUBLISHED' || status === 'RETIRED'
  }

  /**
   * Create a new empty Draft version with next sequential version number
   */
  static async createDraftVersion(
    input: CreateVersionInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(input.priceListId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null
    const currencyIdInt = Number(input.currencyId)

    // Check if cloning is requested
    if (input.cloneFromVersionId) {
      return this.cloneVersion(input.priceListId, input.cloneFromVersionId, input, actorEmployeeId)
    }

    const version = await p.$transaction(async (tx: any) => {
      // Find highest existing version number
      const maxVersion = await tx.priceListVersion.findFirst({
        where: { priceListId: priceListIdBigInt },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      })

      const nextNumber = (maxVersion?.versionNumber ?? 0) + 1

      const created = await tx.priceListVersion.create({
        data: {
          priceListId: priceListIdBigInt,
          versionNumber: nextNumber,
          currencyId: currencyIdInt,
          status: 'DRAFT',
          effectiveFrom: new Date(input.effectiveFrom),
          taxInclusive: input.taxInclusive ?? false,
          notes: input.notes ?? null,
          createdByEmployeeId: actorEmployeeIdBigInt,
        },
      })

      await tx.priceListVersionHistory.create({
        data: {
          priceListId: priceListIdBigInt,
          priceListVersionId: created.id,
          action: 'CREATED',
          actorEmployeeId: actorEmployeeIdBigInt,
          notes: `Created Draft Version ${nextNumber}`,
        },
      })

      return created
    })

    return this.getVersionById(version.id)
  }

  /**
   * Clone an existing version with all items and volume tiers into a new Draft version
   */
  static async cloneVersion(
    priceListId: string | bigint,
    sourceVersionId: string | bigint,
    options?: Partial<CreateVersionInput>,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(priceListId)
    const sourceVersionIdBigInt = BigInt(sourceVersionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const result = await p.$transaction(async (tx: any) => {
      // 1. Fetch source version and its items + tiers
      const source = await tx.priceListVersion.findUnique({
        where: { id: sourceVersionIdBigInt },
        include: {
          items: {
            include: {
              quantityTiers: true,
            },
          },
        },
      })

      if (!source) {
        throw new Error(`SOURCE_VERSION_NOT_FOUND: Source version with ID ${sourceVersionId} does not exist.`)
      }

      // 2. Determine next version number
      const maxVersion = await tx.priceListVersion.findFirst({
        where: { priceListId: priceListIdBigInt },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      })

      const nextNumber = (maxVersion?.versionNumber ?? 0) + 1
      const currencyId = options?.currencyId ? Number(options.currencyId) : source.currencyId
      const effectiveFrom = options?.effectiveFrom ? new Date(options.effectiveFrom) : new Date()
      const taxInclusive = options?.taxInclusive !== undefined ? options.taxInclusive : source.taxInclusive

      // 3. Create cloned draft version
      const newVersion = await tx.priceListVersion.create({
        data: {
          priceListId: priceListIdBigInt,
          versionNumber: nextNumber,
          currencyId,
          status: 'DRAFT',
          effectiveFrom,
          taxInclusive,
          notes: options?.notes ?? `Cloned from Version ${source.versionNumber}`,
          createdByEmployeeId: actorEmployeeIdBigInt,
        },
      })

      // 4. Clone all items and quantity tiers
      for (const item of source.items) {
        const newItem = await tx.priceListItem.create({
          data: {
            priceListVersionId: newVersion.id,
            productId: item.productId,
            productVariantId: item.productVariantId,
            unitOfMeasureId: item.unitOfMeasureId,
            unitPrice: item.unitPrice,
            isActive: item.isActive,
          },
        })

        if (item.quantityTiers && item.quantityTiers.length > 0) {
          for (const tier of item.quantityTiers) {
            await tx.priceListQuantityTier.create({
              data: {
                priceListItemId: newItem.id,
                tierSequence: tier.tierSequence,
                minQuantity: tier.minQuantity,
                maxQuantity: tier.maxQuantity,
                unitPrice: tier.unitPrice,
              },
            })
          }
        }
      }

      // 5. Audit history
      await tx.priceListVersionHistory.create({
        data: {
          priceListId: priceListIdBigInt,
          priceListVersionId: newVersion.id,
          action: 'CREATED',
          actorEmployeeId: actorEmployeeIdBigInt,
          notes: `Cloned Version ${source.versionNumber} to new Draft Version ${nextNumber} with ${source.items.length} items`,
        },
      })

      return newVersion
    })

    return this.getVersionById(result.id)
  }

  /**
   * Update draft version settings
   */
  static async updateDraftVersion(
    versionId: string | bigint,
    input: UpdateDraftVersionInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(versionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!existing) {
      throw new Error(`VERSION_NOT_FOUND: Version with ID ${versionId} does not exist.`)
    }

    if (existing.status !== 'DRAFT') {
      throw new Error(`CANNOT_MODIFY_NON_DRAFT: Only DRAFT versions can be modified. Status is ${existing.status}.`)
    }

    await p.priceListVersion.update({
      where: { id: versionIdBigInt },
      data: {
        ...(input.currencyId ? { currencyId: Number(input.currencyId) } : {}),
        ...(input.effectiveFrom ? { effectiveFrom: new Date(input.effectiveFrom) } : {}),
        ...(input.taxInclusive !== undefined ? { taxInclusive: input.taxInclusive } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    })

    await PricingAuditService.logAction({
      priceListId: existing.priceListId,
      priceListVersionId: versionIdBigInt,
      action: 'UPDATED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: 'Updated draft version settings',
      diffPayload: input as any,
    })

    return this.getVersionById(versionIdBigInt)
  }

  /**
   * Submit draft version for review
   */
  static async submitForApproval(
    input: SubmitVersionInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!existing) {
      throw new Error(`VERSION_NOT_FOUND: Version with ID ${input.versionId} does not exist.`)
    }

    if (!this.isValidTransition(existing.status as VersionStatus, 'PENDING_APPROVAL')) {
      throw new Error(`INVALID_TRANSITION: Cannot transition from ${existing.status} to PENDING_APPROVAL.`)
    }

    // Pre-flight check: must have at least 1 item
    const itemsCount = await p.priceListItem.count({
      where: { priceListVersionId: versionIdBigInt },
    })

    if (itemsCount === 0) {
      throw new Error('VERSION_EMPTY: Cannot submit an empty price list version. Please add items first.')
    }

    await p.priceListVersion.update({
      where: { id: versionIdBigInt },
      data: {
        status: 'PENDING_APPROVAL',
        submittedByEmployeeId: actorEmployeeIdBigInt,
        submittedAt: new Date(),
        notes: input.notes,
      },
    })

    await PricingAuditService.logAction({
      priceListId: existing.priceListId,
      priceListVersionId: versionIdBigInt,
      action: 'SUBMITTED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: input.notes,
    })

    return this.getVersionById(versionIdBigInt)
  }

  /**
   * Approve pending version (enforces separation of duties unless bypass is authorized)
   */
  static async approveVersion(
    input: ApproveVersionInput,
    actorEmployeeId?: string | bigint | null,
    options?: { allowSelfApproval?: boolean }
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!existing) {
      throw new Error(`VERSION_NOT_FOUND: Version with ID ${input.versionId} does not exist.`)
    }

    if (!this.isValidTransition(existing.status as VersionStatus, 'APPROVED')) {
      throw new Error(`INVALID_TRANSITION: Cannot transition from ${existing.status} to APPROVED.`)
    }

    // Separation of duties check: Submitter cannot approve their own submission unless explicitly authorized
    const isSelfApproval = Boolean(
      actorEmployeeIdBigInt &&
      existing.submittedByEmployeeId &&
      existing.submittedByEmployeeId.toString() === actorEmployeeIdBigInt.toString()
    )

    if (isSelfApproval && !options?.allowSelfApproval) {
      throw new Error('SEPARATION_OF_DUTIES_VIOLATION: Submitter cannot self-approve a price list version.')
    }

    await p.priceListVersion.update({
      where: { id: versionIdBigInt },
      data: {
        status: 'APPROVED',
        approvedByEmployeeId: actorEmployeeIdBigInt,
        approvedAt: new Date(),
      },
    })

    const baseNote = input.approvalNotes ?? 'Approved version for publishing'
    const auditNotes =
      isSelfApproval && options?.allowSelfApproval
        ? `[SoD Bypass Authorized] ${baseNote}`
        : baseNote

    await PricingAuditService.logAction({
      priceListId: existing.priceListId,
      priceListVersionId: versionIdBigInt,
      action: 'APPROVED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: auditNotes,
      ...(isSelfApproval && options?.allowSelfApproval
        ? { diffPayload: { sodBypassed: true } }
        : {}),
    })

    return this.getVersionById(versionIdBigInt)
  }

  /**
   * Reject pending version with mandatory reason
   */
  static async rejectVersion(
    input: RejectVersionInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!existing) {
      throw new Error(`VERSION_NOT_FOUND: Version with ID ${input.versionId} does not exist.`)
    }

    if (!this.isValidTransition(existing.status as VersionStatus, 'DRAFT')) {
      throw new Error(`INVALID_TRANSITION: Cannot reject version with status ${existing.status}.`)
    }

    await p.priceListVersion.update({
      where: { id: versionIdBigInt },
      data: {
        status: 'DRAFT',
      },
    })

    await PricingAuditService.logAction({
      priceListId: existing.priceListId,
      priceListVersionId: versionIdBigInt,
      action: 'REJECTED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: input.rejectionReason,
    })

    return this.getVersionById(versionIdBigInt)
  }

  /**
   * Atomically publish version and lock immutability timestamp
   */
  static async publishVersion(
    input: PublishVersionInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const result = await p.$transaction(async (tx: any) => {
      const existing = await tx.priceListVersion.findUnique({
        where: { id: versionIdBigInt },
        include: {
          items: {
            include: {
              quantityTiers: true,
            },
          },
        },
      })

      if (!existing) {
        throw new Error(`VERSION_NOT_FOUND: Version with ID ${input.versionId} does not exist.`)
      }

      if (!this.isValidTransition(existing.status as VersionStatus, 'PUBLISHED')) {
        throw new Error(`INVALID_TRANSITION: Cannot publish version with status ${existing.status}.`)
      }

      if (existing.items.length === 0) {
        throw new Error('CANNOT_PUBLISH_EMPTY_VERSION: A price list version must have at least one item before publishing.')
      }

      // Pre-flight sanity validation on tiers
      for (const item of existing.items) {
        if (item.quantityTiers && item.quantityTiers.length > 0) {
          const tierValidation = validateQuantityTiersContinuity(
            item.quantityTiers.map((t: any) => ({
              minQuantity: t.minQuantity.toString(),
              maxQuantity: t.maxQuantity ? t.maxQuantity.toString() : null,
            }))
          )
          if (!tierValidation.isValid) {
            throw new Error(`INVALID_QUANTITY_TIERS: Item ${item.productId} has invalid tiers: ${tierValidation.error}`)
          }
        }
      }

      // Mark version as PUBLISHED with published_at lock
      const published = await tx.priceListVersion.update({
        where: { id: versionIdBigInt },
        data: {
          status: 'PUBLISHED',
          publishedByEmployeeId: actorEmployeeIdBigInt,
          publishedAt: new Date(),
        },
      })

      await tx.priceListVersionHistory.create({
        data: {
          priceListId: existing.priceListId,
          priceListVersionId: versionIdBigInt,
          action: 'PUBLISHED',
          actorEmployeeId: actorEmployeeIdBigInt,
          notes: `Version ${existing.versionNumber} published and locked as immutable with ${existing.items.length} items.`,
        },
      })

      return published
    })

    return this.getVersionById(result.id)
  }

  /**
   * Retire a published version
   */
  static async retireVersion(
    versionId: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(versionId)
    const actorEmployeeIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null

    const existing = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!existing) {
      throw new Error(`VERSION_NOT_FOUND: Version with ID ${versionId} does not exist.`)
    }

    if (!this.isValidTransition(existing.status as VersionStatus, 'RETIRED')) {
      throw new Error(`INVALID_TRANSITION: Cannot retire version with status ${existing.status}.`)
    }

    await p.priceListVersion.update({
      where: { id: versionIdBigInt },
      data: {
        status: 'RETIRED',
      },
    })

    await PricingAuditService.logAction({
      priceListId: existing.priceListId,
      priceListVersionId: versionIdBigInt,
      action: 'RETIRED',
      actorEmployeeId: actorEmployeeIdBigInt,
      notes: `Version ${existing.versionNumber} retired.`,
    })

    return this.getVersionById(versionIdBigInt)
  }

  /**
   * Get version by ID with item counts
   */
  static async getVersionById(id: string | bigint): Promise<PriceListVersionDTO> {
    const p = prisma as any
    const versionIdBigInt = BigInt(id)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
      include: {
        currency: {
          select: { code: true },
        },
        _count: {
          select: { items: true },
        },
      },
    })

    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Price list version with ID ${id} was not found.`)
    }

    return {
      id: version.id.toString(),
      priceListId: version.priceListId.toString(),
      versionNumber: version.versionNumber,
      currencyId: version.currencyId.toString(),
      currencyCode: version.currency?.code ?? 'EGP',
      status: version.status as VersionStatus,
      effectiveFrom: version.effectiveFrom.toISOString(),
      taxInclusive: version.taxInclusive,
      notes: version.notes,
      createdByEmployeeId: version.createdByEmployeeId?.toString() ?? null,
      submittedByEmployeeId: version.submittedByEmployeeId?.toString() ?? null,
      submittedAt: version.submittedAt?.toISOString() ?? null,
      approvedByEmployeeId: version.approvedByEmployeeId?.toString() ?? null,
      approvedAt: version.approvedAt?.toISOString() ?? null,
      publishedByEmployeeId: version.publishedByEmployeeId?.toString() ?? null,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString(),
      itemsCount: version._count?.items ?? 0,
    }
  }

  /**
   * List all versions for a price list
   */
  static async listVersionsByPriceList(priceListId: string | bigint): Promise<PriceListVersionDTO[]> {
    const p = prisma as any
    const priceListIdBigInt = BigInt(priceListId)

    const records = await p.priceListVersion.findMany({
      where: { priceListId: priceListIdBigInt },
      include: {
        currency: {
          select: { code: true },
        },
        _count: {
          select: { items: true },
        },
      },
      orderBy: { versionNumber: 'desc' },
    })

    return records.map((version: any) => ({
      id: version.id.toString(),
      priceListId: version.priceListId.toString(),
      versionNumber: version.versionNumber,
      currencyId: version.currencyId.toString(),
      currencyCode: version.currency?.code ?? 'EGP',
      status: version.status as VersionStatus,
      effectiveFrom: version.effectiveFrom.toISOString(),
      taxInclusive: version.taxInclusive,
      notes: version.notes,
      createdByEmployeeId: version.createdByEmployeeId?.toString() ?? null,
      submittedByEmployeeId: version.submittedByEmployeeId?.toString() ?? null,
      submittedAt: version.submittedAt?.toISOString() ?? null,
      approvedByEmployeeId: version.approvedByEmployeeId?.toString() ?? null,
      approvedAt: version.approvedAt?.toISOString() ?? null,
      publishedByEmployeeId: version.publishedByEmployeeId?.toString() ?? null,
      publishedAt: version.publishedAt?.toISOString() ?? null,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString(),
      itemsCount: version._count?.items ?? 0,
    }))
  }
}

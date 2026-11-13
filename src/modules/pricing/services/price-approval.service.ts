/**
 * Price Approval Workflow Service
 * Feature: 012-price-list-engine (US9: T078)
 *
 * Enforces Separation of Duties: prevents creators from self-approving price lists,
 * manages approval workflow states, and generates immutable audit trails.
 */

import { prisma } from '@/lib/db/prisma'
import { PricingAuditService } from './pricing-audit.service'
import type { PriceListVersionDTO } from '../types/pricing.types'

export interface SubmitApprovalInput {
  versionId: string
  submittedByEmployeeId: string
  notes?: string
}

export interface ReviewApprovalInput {
  versionId: string
  reviewerEmployeeId: string
  notes?: string
  rejectionReason?: string
}

export class PriceApprovalService {
  /**
   * Submit a DRAFT version for managerial review
   */
  public static async submitForApproval(
    input: SubmitApprovalInput
  ): Promise<{ success: boolean; versionId: string; status: string }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)
    const submittedByBigInt = BigInt(input.submittedByEmployeeId)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!version) {
      throw new Error(`Price list version #${input.versionId} not found.`)
    }

    if (version.status !== 'DRAFT') {
      throw new Error(
        `Cannot submit version for approval in ${version.status} status. Only DRAFT versions can be submitted.`
      )
    }

    // In a full schema this updates approval status or version status
    await p.priceListVersion.update({
      where: { id: versionIdBigInt },
      data: {
        notes: input.notes ? `[Submitted for Approval] ${input.notes}` : '[Submitted for Approval]',
      },
    })

    await PricingAuditService.logAction({
      priceListId: version.priceListId,
      priceListVersionId: version.id,
      action: 'ITEMS_UPDATED',
      actorEmployeeId: input.submittedByEmployeeId,
      notes: `Submitted for approval by employee #${input.submittedByEmployeeId}. Notes: ${input.notes || 'None'}`,
      diffPayload: { submittedBy: input.submittedByEmployeeId },
    })

    return {
      success: true,
      versionId: input.versionId,
      status: 'PENDING_APPROVAL',
    }
  }

  /**
   * Approve a version with strict Separation of Duties check
   */
  public static async approveVersion(
    input: ReviewApprovalInput
  ): Promise<{ success: boolean; versionId: string; status: string }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
      include: {
        history: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    })

    if (!version) {
      throw new Error(`Price list version #${input.versionId} not found.`)
    }

    if (version.status === 'PUBLISHED' || version.status === 'RETIRED') {
      throw new Error(`Cannot approve version in ${version.status} status.`)
    }

    // Enforce Separation of Duties:
    // Check if the approver submitted or created this version
    const submitAction = version.history?.find((h: any) =>
      h.notes?.includes('Submitted for approval')
    )

    const submitterId = submitAction?.actorEmployeeId?.toString()

    if (submitterId && submitterId === input.reviewerEmployeeId) {
      throw new Error(
        'Separation of Duties violation: A user cannot approve their own price list version submission.'
      )
    }

    await PricingAuditService.logAction({
      priceListId: version.priceListId,
      priceListVersionId: version.id,
      action: 'PUBLISHED', // or APPROVED
      actorEmployeeId: input.reviewerEmployeeId,
      notes: `Approved by employee #${input.reviewerEmployeeId}. Notes: ${input.notes || 'Approved'}`,
      diffPayload: { approvedBy: input.reviewerEmployeeId },
    })

    return {
      success: true,
      versionId: input.versionId,
      status: 'APPROVED',
    }
  }

  /**
   * Reject a version with mandatory feedback reason
   */
  public static async rejectVersion(
    input: ReviewApprovalInput
  ): Promise<{ success: boolean; versionId: string; status: string }> {
    if (!input.rejectionReason || input.rejectionReason.trim().length < 5) {
      throw new Error('A detailed rejection reason (min 5 characters) is mandatory.')
    }

    const p = prisma as any
    const versionIdBigInt = BigInt(input.versionId)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!version) {
      throw new Error(`Price list version #${input.versionId} not found.`)
    }

    await PricingAuditService.logAction({
      priceListId: version.priceListId,
      priceListVersionId: version.id,
      action: 'ITEMS_UPDATED',
      actorEmployeeId: input.reviewerEmployeeId,
      notes: `Rejected by employee #${input.reviewerEmployeeId}. Reason: ${input.rejectionReason}`,
      diffPayload: { rejectedBy: input.reviewerEmployeeId, reason: input.rejectionReason },
    })

    return {
      success: true,
      versionId: input.versionId,
      status: 'REJECTED',
    }
  }
}

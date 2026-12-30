/**
 * Approval Policies & Governance Server Functions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/api/approval.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { logSecurityEvent } from '../services/audit.server'
import {
  createApprovalPolicySchema,
  recordApprovalActionSchema,
  evaluateDocumentApproval,
} from '../schemas/approval.schema'
import type { ApprovalPolicyEntity } from '../types/rbac.types'

/**
 * Server function: Get all approval policies
 */
export const getApprovalPoliciesServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        documentType: z.string().optional(),
        isActive: z.boolean().optional(),
      })
      .parse(data || {})
  )
  .handler(async ({ data }): Promise<ApprovalPolicyEntity[]> => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.approval_policies.view', 'security.approval_policies'],
    })
    const where: any = {
      OR: [{ branchId: null }, { branch: { companyId: ctx.companyId } }],
    }
    if (data.documentType) {
      where.documentType = data.documentType
    }
    if (data.isActive !== undefined) {
      where.isActive = data.isActive
    }

    const policies = await prisma.approvalPolicy.findMany({
      where,
      orderBy: [{ documentType: 'asc' }, { approvalLevel: 'asc' }],
      include: {
        branch: { select: { id: true, name: true } },
        warehouse: { select: { id: true, name: true } },
      },
    })

    return policies.map((p) => ({
      id: p.id,
      documentType: p.documentType,
      name: p.name,
      description: p.description,
      minAmount: p.minAmount ? Number(p.minAmount) : null,
      maxAmount: p.maxAmount ? Number(p.maxAmount) : null,
      minQuantity: p.minQuantity ? Number(p.minQuantity) : null,
      maxQuantity: p.maxQuantity ? Number(p.maxQuantity) : null,
      branchId: p.branchId ? p.branchId.toString() : null,
      branchName: p.branch?.name || null,
      warehouseId: p.warehouseId ? p.warehouseId.toString() : null,
      warehouseName: p.warehouse?.name || null,
      approvalLevel: p.approvalLevel,
      requiredPermissionKey: p.requiredPermissionKey,
      allowSelfApproval: p.allowSelfApproval,
      isActive: p.isActive,
    }))
  })

/**
 * Server function: Create new approval policy
 */
export const createApprovalPolicyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createApprovalPolicySchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.approval_policies.manage', 'security.approval_policies'],
    })
    const policy = await prisma.approvalPolicy.create({
      data: {
        documentType: data.documentType,
        name: data.name,
        description: data.description,
        minAmount: data.minAmount !== undefined && data.minAmount !== null ? data.minAmount : null,
        maxAmount: data.maxAmount !== undefined && data.maxAmount !== null ? data.maxAmount : null,
        minQuantity: data.minQuantity !== undefined && data.minQuantity !== null ? data.minQuantity : null,
        maxQuantity: data.maxQuantity !== undefined && data.maxQuantity !== null ? data.maxQuantity : null,
        branchId: data.branchId ? BigInt(data.branchId) : null,
        warehouseId: data.warehouseId ? BigInt(data.warehouseId) : null,
        approvalLevel: data.approvalLevel,
        requiredPermissionKey: data.requiredPermissionKey,
        allowSelfApproval: data.allowSelfApproval,
        isActive: true,
      },
    })

    await logSecurityEvent({
      eventType: 'APPROVAL_POLICY_CREATED',
      targetEntityType: 'POLICY',
      targetEntityId: policy.id,
      newValues: {
        documentType: data.documentType,
        name: data.name,
        approvalLevel: data.approvalLevel,
        requiredPermissionKey: data.requiredPermissionKey,
        allowSelfApproval: data.allowSelfApproval,
      },
      reason: 'Created new operational approval governance policy',
    })

    return {
      success: true,
      message: 'Approval policy created successfully',
      policyId: policy.id,
    }
  })

/**
 * Server function: Toggle approval policy active status
 */
export const toggleApprovalPolicyStatusServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        policyId: z.string().uuid(),
        isActive: z.boolean(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.approval_policies.manage', 'security.approval_policies'],
    })
    const updated = await prisma.approvalPolicy.updateMany({
      where: {
        id: data.policyId,
        OR: [{ branchId: null }, { branch: { companyId: ctx.companyId } }],
      },
      data: { isActive: data.isActive },
    })
    if (updated.count === 0) {
      throw new Error('Approval policy not found')
    }

    await logSecurityEvent({
      actorAuthId: ctx.authUserId,
      actorEmployeeId: ctx.employeeId,
      eventType: 'APPROVAL_POLICY_STATUS_CHANGED',
      targetEntityType: 'POLICY',
      targetEntityId: data.policyId,
      newValues: { isActive: data.isActive },
      reason: `Approval policy ${data.isActive ? 'activated' : 'deactivated'}`,
    })

    return {
      success: true,
      message: `Policy ${data.isActive ? 'activated' : 'deactivated'}`,
    }
  })

/**
 * Server function: Evaluate if a document can be approved by an employee
 */
export const evaluateDocumentApprovalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        documentType: z.string(),
        documentId: z.string(),
        submitterEmployeeId: z.string(),
        approverEmployeeId: z.string(),
        amount: z.number().optional().nullable(),
        quantity: z.number().optional().nullable(),
        branchId: z.string().optional().nullable(),
        warehouseId: z.string().optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: ['security.approval_policies.view', 'security.approval_policies'],
    })
    // 1. Fetch matching active policies for document type
    const policies = await prisma.approvalPolicy.findMany({
      where: {
        documentType: data.documentType,
        isActive: true,
      },
      orderBy: { approvalLevel: 'asc' },
    })

    if (policies.length === 0) {
      return {
        requiresApproval: false,
        canApprove: true,
        reason: 'No approval policies configured for this document type; proceeding with standard execution',
      }
    }

    // 2. Fetch approver permissions
    const approverId = BigInt(data.approverEmployeeId)
    const assignments = await prisma.employeeRoleAssignment.findMany({
      where: { employeeId: approverId, status: 'ACTIVE' },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
      },
    })

    const approverPermissions: string[] = []
    for (const a of assignments) {
      for (const rp of a.role.rolePermissions) {
        approverPermissions.push(rp.permission.key)
      }
    }

    // 3. Evaluate each policy
    for (const p of policies) {
      const result = evaluateDocumentApproval({
        policy: {
          id: p.id,
          documentType: p.documentType,
          minAmount: p.minAmount ? Number(p.minAmount) : null,
          maxAmount: p.maxAmount ? Number(p.maxAmount) : null,
          minQuantity: p.minQuantity ? Number(p.minQuantity) : null,
          maxQuantity: p.maxQuantity ? Number(p.maxQuantity) : null,
          branchId: p.branchId ? p.branchId.toString() : null,
          warehouseId: p.warehouseId ? p.warehouseId.toString() : null,
          approvalLevel: p.approvalLevel,
          requiredPermissionKey: p.requiredPermissionKey,
          allowSelfApproval: p.allowSelfApproval,
          isActive: p.isActive,
        },
        document: {
          documentType: data.documentType,
          documentId: data.documentId,
          submitterEmployeeId: data.submitterEmployeeId,
          amount: data.amount,
          quantity: data.quantity,
          branchId: data.branchId,
          warehouseId: data.warehouseId,
        },
        approver: {
          employeeId: data.approverEmployeeId,
          permissions: approverPermissions,
        },
      })

      if (result.policyApplies) {
        return {
          requiresApproval: true,
          canApprove: result.canApprove,
          reason: result.reason,
          matchedPolicyId: p.id,
          approvalLevel: p.approvalLevel,
        }
      }
    }

    return {
      requiresApproval: false,
      canApprove: true,
      reason: 'No policy thresholds matched for this document; approval not required',
    }
  })

/**
 * Server function: Record an approval, rejection, or cancellation action
 */
export const recordApprovalActionServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => recordApprovalActionSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['security.approval_policies.manage', 'security.approval_policies'],
    })
    const approverEmployeeId = ctx.employeeId

    const action = await prisma.approvalAction.create({
      data: {
        policyId: data.policyId || null,
        documentType: data.documentType,
        documentId: data.documentId,
        approverEmployeeId,
        action: data.action,
        approvalLevel: data.approvalLevel,
        comments: data.comments,
      },
    })

    await logSecurityEvent({
      eventType: `DOCUMENT_${data.action}`,
      targetEntityType: 'DOCUMENT',
      targetEntityId: action.id,
      targetEmployeeId: approverEmployeeId,
      newValues: {
        documentType: data.documentType,
        documentId: data.documentId,
        action: data.action,
        approvalLevel: data.approvalLevel,
      },
      reason: data.comments || `Document ${data.action.toLowerCase()}`,
    })

    return {
      success: true,
      message: `Document action '${data.action}' recorded successfully`,
      actionId: action.id,
    }
  })

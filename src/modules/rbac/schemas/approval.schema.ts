/**
 * Approval Policy & Governance Zod Schemas
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/schemas/approval.schema
 */

import { z } from 'zod'

export const standardDocumentTypes = [
  { value: 'PURCHASE_ORDER', label: 'Purchase Order' },
  { value: 'SALES_ORDER', label: 'Sales Order' },
  { value: 'STOCK_TRANSFER', label: 'Stock Transfer' },
  { value: 'STOCK_ADJUSTMENT', label: 'Stock Adjustment' },
  { value: 'PRICE_CHANGE', label: 'Price Change' },
  { value: 'CREDIT_NOTE', label: 'Credit Note' },
  { value: 'EXPENSE_CLAIM', label: 'Expense Claim' },
] as const

export const createApprovalPolicySchema = z
  .object({
    documentType: z.string().min(1, 'Document type is required'),
    name: z.string().min(3, 'Policy name must be at least 3 characters'),
    description: z.string().optional().nullable(),
    minAmount: z.number().nonnegative().optional().nullable(),
    maxAmount: z.number().nonnegative().optional().nullable(),
    minQuantity: z.number().nonnegative().optional().nullable(),
    maxQuantity: z.number().nonnegative().optional().nullable(),
    branchId: z.string().optional().nullable(),
    warehouseId: z.string().optional().nullable(),
    approvalLevel: z.number().int().min(1, 'Approval level must be at least 1').default(1),
    requiredPermissionKey: z.string().min(1, 'Required permission key is required'),
    allowSelfApproval: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.minAmount !== undefined && data.minAmount !== null && data.maxAmount !== undefined && data.maxAmount !== null) {
        if (data.maxAmount < data.minAmount) {
          return false
        }
      }
      return true
    },
    {
      message: 'Maximum amount cannot be less than minimum amount',
      path: ['maxAmount'],
    }
  )

export type CreateApprovalPolicyInput = z.infer<typeof createApprovalPolicySchema>

export const recordApprovalActionSchema = z.object({
  policyId: z.string().uuid().optional().nullable(),
  documentType: z.string().min(1, 'Document type is required'),
  documentId: z.string().min(1, 'Document ID is required'),
  approverEmployeeId: z.string().min(1, 'Approver employee ID is required'),
  action: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']),
  approvalLevel: z.number().int().min(1).default(1),
  comments: z.string().max(1000).optional().nullable(),
})

export type RecordApprovalActionInput = z.infer<typeof recordApprovalActionSchema>

export interface DocumentApprovalCheckInput {
  policy: {
    id: string
    documentType: string
    minAmount?: number | null
    maxAmount?: number | null
    minQuantity?: number | null
    maxQuantity?: number | null
    branchId?: string | null
    warehouseId?: string | null
    approvalLevel: number
    requiredPermissionKey: string
    allowSelfApproval: boolean
    isActive: boolean
  }
  document: {
    documentType: string
    documentId: string
    submitterEmployeeId: string
    amount?: number | null
    quantity?: number | null
    branchId?: string | null
    warehouseId?: string | null
  }
  approver: {
    employeeId: string
    permissions: string[]
    branchId?: string | null
    warehouseId?: string | null
  }
}

export interface DocumentApprovalCheckResult {
  canApprove: boolean
  reason: string
  policyApplies: boolean
}

/**
 * Pure function: Evaluate if an approval policy applies to a document and if the approver is authorized
 */
export function evaluateDocumentApproval(
  input: DocumentApprovalCheckInput
): DocumentApprovalCheckResult {
  const { policy, document, approver } = input

  if (!policy.isActive) {
    return {
      canApprove: false,
      reason: 'Approval policy is inactive',
      policyApplies: false,
    }
  }

  // 1. Check document type match
  if (policy.documentType !== document.documentType) {
    return {
      canApprove: false,
      reason: `Policy document type '${policy.documentType}' does not match document type '${document.documentType}'`,
      policyApplies: false,
    }
  }

  // 2. Check facility scopes
  if (policy.branchId && policy.branchId !== document.branchId) {
    return {
      canApprove: false,
      reason: 'Policy branch scope does not match document branch',
      policyApplies: false,
    }
  }

  if (policy.warehouseId && policy.warehouseId !== document.warehouseId) {
    return {
      canApprove: false,
      reason: 'Policy warehouse scope does not match document warehouse',
      policyApplies: false,
    }
  }

  // 3. Check amount threshold matching
  if (document.amount !== undefined && document.amount !== null) {
    if (policy.minAmount !== undefined && policy.minAmount !== null && document.amount < policy.minAmount) {
      return {
        canApprove: false,
        reason: `Document amount ${document.amount} is below policy minimum threshold ${policy.minAmount}`,
        policyApplies: false,
      }
    }
    if (policy.maxAmount !== undefined && policy.maxAmount !== null && document.amount > policy.maxAmount) {
      return {
        canApprove: false,
        reason: `Document amount ${document.amount} exceeds policy maximum threshold ${policy.maxAmount}`,
        policyApplies: false,
      }
    }
  }

  // 4. Check quantity threshold matching
  if (document.quantity !== undefined && document.quantity !== null) {
    if (policy.minQuantity !== undefined && policy.minQuantity !== null && document.quantity < policy.minQuantity) {
      return {
        canApprove: false,
        reason: `Document quantity ${document.quantity} is below policy minimum threshold ${policy.minQuantity}`,
        policyApplies: false,
      }
    }
    if (policy.maxQuantity !== undefined && policy.maxQuantity !== null && document.quantity > policy.maxQuantity) {
      return {
        canApprove: false,
        reason: `Document quantity ${document.quantity} exceeds policy maximum threshold ${policy.maxQuantity}`,
        policyApplies: false,
      }
    }
  }

  // Policy applies! Now check approver authorization
  // 5. Segregation of Duties (Anti-Self-Approval)
  if (!policy.allowSelfApproval && approver.employeeId === document.submitterEmployeeId) {
    return {
      canApprove: false,
      reason: 'Segregation of Duties violation: Submitter cannot approve their own document submission',
      policyApplies: true,
    }
  }

  // 6. Check required approval permission
  if (!approver.permissions.includes(policy.requiredPermissionKey) && !approver.permissions.includes('*')) {
    return {
      canApprove: false,
      reason: `Approver lacks required approval permission '${policy.requiredPermissionKey}'`,
      policyApplies: true,
    }
  }

  return {
    canApprove: true,
    reason: `Authorized to approve document level ${policy.approvalLevel} under policy '${policy.id}'`,
    policyApplies: true,
  }
}


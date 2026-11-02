import { describe, it, expect } from 'vitest'
import {
  createApprovalPolicySchema,
  recordApprovalActionSchema,
  evaluateDocumentApproval,
} from '@/modules/rbac/schemas/approval.schema'

describe('Approval Policies & Segregation of Duties (User Story 8)', () => {
  describe('Zod Validation Rules', () => {
    it('accepts a valid approval policy definition', () => {
      const valid = {
        documentType: 'PURCHASE_ORDER',
        name: 'High-Value Purchase Order Approval',
        minAmount: 5000,
        maxAmount: 50000,
        approvalLevel: 2,
        requiredPermissionKey: 'purchasing.orders.approve',
        allowSelfApproval: false,
      }
      const res = createApprovalPolicySchema.safeParse(valid)
      expect(res.success).toBe(true)
    })

    it('rejects policy when maxAmount is less than minAmount', () => {
      const invalid = {
        documentType: 'PURCHASE_ORDER',
        name: 'Invalid Inverted Range Policy',
        minAmount: 10000,
        maxAmount: 2000,
        approvalLevel: 1,
        requiredPermissionKey: 'purchasing.orders.approve',
      }
      const res = createApprovalPolicySchema.safeParse(invalid)
      expect(res.success).toBe(false)
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('Maximum amount cannot be less than minimum amount')
      }
    })

    it('validates approval action recording schema', () => {
      const valid = {
        policyId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        documentType: 'PURCHASE_ORDER',
        documentId: 'PO-2026-0042',
        approverEmployeeId: '15',
        action: 'APPROVED' as const,
        approvalLevel: 1,
        comments: 'Verified vendor pricing and budget allocation',
      }
      const res = recordApprovalActionSchema.safeParse(valid)
      expect(res.success).toBe(true)
    })
  })

  describe('Document Approval Evaluation & Anti-Self-Approval', () => {
    const policy = {
      id: 'pol-po-high',
      documentType: 'PURCHASE_ORDER',
      minAmount: 5000,
      maxAmount: 50000,
      approvalLevel: 1,
      requiredPermissionKey: 'purchasing.orders.approve',
      allowSelfApproval: false,
      isActive: true,
    }

    it('applies policy when document amount falls within range', () => {
      const res = evaluateDocumentApproval({
        policy,
        document: {
          documentType: 'PURCHASE_ORDER',
          documentId: 'PO-100',
          submitterEmployeeId: '1',
          amount: 12000,
        },
        approver: {
          employeeId: '2',
          permissions: ['purchasing.orders.approve'],
        },
      })

      expect(res.policyApplies).toBe(true)
      expect(res.canApprove).toBe(true)
      expect(res.reason).toContain('Authorized to approve')
    })

    it('does not apply policy when amount is below minimum threshold', () => {
      const res = evaluateDocumentApproval({
        policy,
        document: {
          documentType: 'PURCHASE_ORDER',
          documentId: 'PO-101',
          submitterEmployeeId: '1',
          amount: 2500, // below 5000
        },
        approver: {
          employeeId: '2',
          permissions: ['purchasing.orders.approve'],
        },
      })

      expect(res.policyApplies).toBe(false)
      expect(res.canApprove).toBe(false)
      expect(res.reason).toContain('below policy minimum threshold')
    })

    it('STRICT ENFORCEMENT: Rejects approval when document submitter attempts self-approval', () => {
      const res = evaluateDocumentApproval({
        policy,
        document: {
          documentType: 'PURCHASE_ORDER',
          documentId: 'PO-102',
          submitterEmployeeId: '10', // submitter is 10
          amount: 8000,
        },
        approver: {
          employeeId: '10', // approver is ALSO 10 (self-approval attempt!)
          permissions: ['purchasing.orders.approve'],
        },
      })

      expect(res.policyApplies).toBe(true)
      expect(res.canApprove).toBe(false)
      expect(res.reason).toContain('Segregation of Duties violation: Submitter cannot approve their own document')
    })

    it('permits self-approval only if policy explicitly allows it', () => {
      const permissivePolicy = {
        ...policy,
        allowSelfApproval: true,
      }

      const res = evaluateDocumentApproval({
        policy: permissivePolicy,
        document: {
          documentType: 'PURCHASE_ORDER',
          documentId: 'PO-103',
          submitterEmployeeId: '10',
          amount: 8000,
        },
        approver: {
          employeeId: '10',
          permissions: ['purchasing.orders.approve'],
        },
      })

      expect(res.canApprove).toBe(true)
    })

    it('rejects approval when approver lacks the required permission key', () => {
      const res = evaluateDocumentApproval({
        policy,
        document: {
          documentType: 'PURCHASE_ORDER',
          documentId: 'PO-104',
          submitterEmployeeId: '1',
          amount: 15000,
        },
        approver: {
          employeeId: '2',
          permissions: ['inventory.products.view'], // missing purchasing.orders.approve
        },
      })

      expect(res.policyApplies).toBe(true)
      expect(res.canApprove).toBe(false)
      expect(res.reason).toContain("Approver lacks required approval permission 'purchasing.orders.approve'")
    })
  })
})


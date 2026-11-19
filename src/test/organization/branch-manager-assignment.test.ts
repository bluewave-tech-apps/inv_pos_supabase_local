/**
 * Unit tests for Branch Manager Assignment, Governance & Validation
 * @module test/organization/branch-manager-assignment.test
 */

import { describe, it, expect } from 'vitest'
import {
  assignBranchManagerSchema,
  createBranchSchema,
  updateBranchSchema,
} from '@/modules/organization/schemas/organization.schema'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import enTranslations from '@/lib/i18n/locales/en.json'
import arTranslations from '@/lib/i18n/locales/ar.json'

describe('Branch Manager Assignment: Schemas & Validation', () => {
  it('validates assignBranchManagerSchema with valid input', () => {
    const input = {
      branchId: '101',
      managerEmployeeId: '5001',
      reason: 'Promoted to Branch Manager',
    }
    const parsed = assignBranchManagerSchema.parse(input)
    expect(parsed.branchId).toBe(101n)
    expect(parsed.managerEmployeeId).toBe(5001n)
    expect(parsed.reason).toBe('Promoted to Branch Manager')
  })

  it('rejects assignBranchManagerSchema with missing managerEmployeeId', () => {
    const input = {
      branchId: '101',
    }
    expect(() => assignBranchManagerSchema.parse(input)).toThrow()
  })

  it('validates createBranchSchema with optional managerEmployeeId', () => {
    const inputWithManager = {
      companyId: '1',
      branchCode: 'BR-CAI-01',
      name: 'Cairo Main Branch',
      branchTypeId: 1,
      managerEmployeeId: '5001',
      isActive: true,
    }
    const parsed = createBranchSchema.parse(inputWithManager)
    expect(parsed.managerEmployeeId).toBe(5001n)

    const inputWithoutManager = {
      companyId: '1',
      branchCode: 'BR-CAI-02',
      name: 'Cairo South Branch',
      branchTypeId: 1,
      isActive: true,
    }
    const parsedWithout = createBranchSchema.parse(inputWithoutManager)
    expect(parsedWithout.managerEmployeeId).toBeUndefined()
  })

  it('validates updateBranchSchema with managerEmployeeId', () => {
    const input = {
      id: '101',
      companyId: '1',
      branchCode: 'BR-CAI-01',
      name: 'Cairo Main Hub',
      branchTypeId: 1,
      managerEmployeeId: '5002',
      isActive: true,
    }
    const parsed = updateBranchSchema.parse(input)
    expect(parsed.managerEmployeeId).toBe(5002n)
  })
})

describe('Branch Manager RBAC & Security Governance', () => {
  it('registers organization.branch.assign_manager permission in the catalog', () => {
    const perm = STANDARD_PERMISSIONS.find((p) => p.key === 'organization.branch.assign_manager')
    expect(perm).toBeDefined()
    expect(perm?.moduleKey).toBe('organization')
    expect(perm?.resource).toBe('branch')
    expect(perm?.action).toBe('assign_manager')
    expect(perm?.sensitivity).toBe('ELEVATED')
  })

  it('seeds organization.branch.assign_manager to security_administrator role', () => {
    const secAdmin = DEFAULT_ROLES.find((r) => r.key === 'security_administrator')
    expect(secAdmin).toBeDefined()
    expect(secAdmin?.defaultPermissionKeys).toContain('organization.branch.assign_manager')
  })
})

describe('Branch Manager Localization Symmetry (EN & AR)', () => {
  const branchKeys = [
    'colManager',
    'unassigned',
    'assignAction',
    'reassignAction',
    'assignOrChangeManager',
    'unassignedNotice',
    'managerGovernanceAlertTitle',
    'singleBranchNeedsManager',
    'multipleBranchesNeedManager',
    'branchesRequiringAction',
    'selectManager',
    'selectManagerPrompt',
    'currentManagerBadge',
    'assignedBadge',
    'assignedElsewhereBadge',
    'availableBadge',
    'loadingManagers',
    'errorLoadingManagers',
    'searchManagers',
    'noEligibleManagers',
    'noEligibleWarning',
    'managerRequired',
    'reassignManagerTitle',
    'assignManagerTitle',
    'assignManagerSubtitle',
    'colBranch',
    'currentManager',
    'designatedManager',
    'managerPickerHelper',
    'assignReasonLabel',
    'assignReasonPlaceholder',
    'saveReassignment',
    'saveAssignment',
    'managerAssignRestricted',
    'managerCreateHelp',
    'noManagerPill',
  ] as const

  it('ensures all branch manager localization keys exist in both en.json and ar.json', () => {
    const enBranches = (enTranslations as any).lookups?.pages?.branches || {}
    const arBranches = (arTranslations as any).lookups?.pages?.branches || {}

    for (const key of branchKeys) {
      expect(enBranches[key], `Missing English key lookups.pages.branches.${key}`).toBeDefined()
      expect(arBranches[key], `Missing Arabic key lookups.pages.branches.${key}`).toBeDefined()
    }
  })

  it('ensures common blocked status and employee managedBranch keys exist in both locales', () => {
    expect((enTranslations as any).common?.status?.blocked).toBe('Blocked')
    expect((arTranslations as any).common?.status?.blocked).toBe('محظور')

    expect((enTranslations as any).employees?.detail?.managedBranch).toBeDefined()
    expect((arTranslations as any).employees?.detail?.managedBranch).toBeDefined()
  })
})

/**
 * Unit & Integration Tests: Supplier Registration & Status Lifecycle
 * Feature: 009-supplier-management (US1: T012)
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { SupplierService } from '@/modules/suppliers/services/supplier.service'
import { SupplierCategoryService } from '@/modules/suppliers/services/supplier-category.service'

describe('US1: Supplier Registration, Classification & Status Lifecycle', () => {
  const supplierService = new SupplierService()
  const categoryService = new SupplierCategoryService()

  let companyId: bigint
  let categoryId: bigint
  let employee1Id: bigint
  let employee2Id: bigint
  const suffix = Date.now().toString().slice(-6)

  beforeAll(async () => {
    // 1. Locate enterprise company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    // 2. Locate or create employees for submitter & approver
    const employees = await prisma.employee.findMany({
      where: { primaryBranch: { companyId: company.id } },
      take: 2,
    })

    if (employees.length >= 2) {
      employee1Id = employees[0].id
      employee2Id = employees[1].id
    } else {
      const branch = await prisma.branch.findFirstOrThrow({ where: { companyId: company.id } })
      const emp1 = await prisma.employee.create({
        data: {
          primaryBranchId: branch.id,
          employeeNumber: `EMP-S1-${suffix}`,
          firstName: 'Submitter',
          lastName: 'Officer',
          email: `submitter-${suffix}@test.com`,
          status: 'ACTIVE',
        },
      })
      const emp2 = await prisma.employee.create({
        data: {
          primaryBranchId: branch.id,
          employeeNumber: `EMP-S2-${suffix}`,
          firstName: 'Approver',
          lastName: 'Director',
          email: `approver-${suffix}@test.com`,
          status: 'ACTIVE',
        },
      })
      employee1Id = emp1.id
      employee2Id = emp2.id
    }

    // 3. Create a test supplier category
    const cat = await categoryService.createCategory({
      companyId: company.id.toString(),
      code: `CAT-TEST-${suffix}`,
      name: `Test Raw Materials ${suffix}`,
      description: 'Test category for automated lifecycle suite',
    })
    categoryId = BigInt(cat.id)
  })

  it('1. Successfully registers a new Draft supplier with category and valid credentials', async () => {
    const code = `SUP-DRAFT-${suffix}`
    const supplier = await supplierService.createSupplier({
      companyId: companyId.toString(),
      code,
      name: `Global Packaging Solutions ${suffix}`,
      legalName: `Global Packaging Solutions SAE`,
      supplierType: 'COMPANY',
      categoryId: categoryId.toString(),
      taxNumber: `TAX-${suffix}-1`,
      commercialRegister: `CR-${suffix}-1`,
      paymentMode: 'CREDIT',
      creditLimit: '75000.0000',
      creditPeriodDays: 45,
      email: `procurement@pkg-${suffix}.com`,
      phone: '+20 2 2456 7890',
      notes: 'Initial test onboarding',
    })

    expect(supplier.id).toBeDefined()
    expect(supplier.code).toBe(code)
    expect(supplier.status).toBe('DRAFT')
    expect(supplier.complianceStatus).toBe('PENDING')
    expect(supplier.paymentMode).toBe('CREDIT')
    expect(supplier.creditPeriodDays).toBe(45)
    expect(supplier.categoryName).toContain('Test Raw Materials')
  })

  it('2. Prevents registration with duplicate tax ID within the same company', async () => {
    const duplicateTaxNumber = `TAX-DUP-${suffix}`

    // First supplier
    await supplierService.createSupplier({
      companyId: companyId.toString(),
      code: `SUP-TAX1-${suffix}`,
      name: `First Vendor ${suffix}`,
      taxNumber: duplicateTaxNumber,
    })

    // Second supplier with same tax number
    await expect(
      supplierService.createSupplier({
        companyId: companyId.toString(),
        code: `SUP-TAX2-${suffix}`,
        name: `Second Vendor ${suffix}`,
        taxNumber: duplicateTaxNumber,
      }),
    ).rejects.toThrow(/already registered/i)
  })

  it('3. Governs the state machine transitions: DRAFT -> PENDING_APPROVAL -> ACTIVE', async () => {
    const supplier = await supplierService.createSupplier({
      companyId: companyId.toString(),
      code: `SUP-LIFECYCLE-${suffix}`,
      name: `Lifecycle Vendor ${suffix}`,
      taxNumber: `TAX-LC-${suffix}`,
      paymentMode: 'CREDIT',
    })

    // Step A: Submit for Approval
    const pendingSupplier = await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'PENDING_APPROVAL',
        reason: 'All corporate onboarding documents submitted for verification',
      },
      employee1Id.toString(),
    )

    expect(pendingSupplier.status).toBe('PENDING_APPROVAL')

    // Step B: Approve by authorized employee (Status -> ACTIVE)
    const activeSupplier = await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'ACTIVE',
        reason: 'Procurement director approved legal background and financial checks',
      },
      employee2Id.toString(),
    )

    expect(activeSupplier.status).toBe('ACTIVE')

    // Step C: Verify status history audit records created
    const history = await supplierService.getStatusHistory(supplier.id)
    expect(history.length).toBeGreaterThanOrEqual(2)

    const draftToPending = history.find(
      (h) => h.fromStatus === 'DRAFT' && h.toStatus === 'PENDING_APPROVAL',
    )
    expect(draftToPending).toBeDefined()
    expect(draftToPending?.reason).toContain('documents submitted')

    const pendingToActive = history.find(
      (h) => h.fromStatus === 'PENDING_APPROVAL' && h.toStatus === 'ACTIVE',
    )
    expect(pendingToActive).toBeDefined()
    expect(pendingToActive?.changedByEmployeeId).toBe(employee2Id.toString())
  })

  it('4. Enforces valid status transitions: Rejects invalid transitions', async () => {
    const supplier = await supplierService.createSupplier({
      companyId: companyId.toString(),
      code: `SUP-INVALID-TRANS-${suffix}`,
      name: `Invalid Trans Vendor ${suffix}`,
    })

    // DRAFT directly to BLOCKED without justification or active status
    await expect(
      supplierService.transitionStatus(
        {
          supplierId: supplier.id,
          toStatus: 'BLOCKED',
          reason: 'Immediate block',
        },
        employee1Id.toString(),
      ),
    ).rejects.toThrow(/invalid status transition/i)
  })

  it('5. Suspends and Blocks an Active vendor with mandatory audit justification', async () => {
    const supplier = await supplierService.createSupplier({
      companyId: companyId.toString(),
      code: `SUP-SUSP-${suffix}`,
      name: `Suspension Test Vendor ${suffix}`,
    })

    // Fast-forward to ACTIVE
    await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'PENDING_APPROVAL',
        reason: 'Fast-forward to pending',
      },
      employee1Id.toString(),
    )

    await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'ACTIVE',
        reason: 'Fast-forward to active',
      },
      employee2Id.toString(),
    )

    // Transition ACTIVE -> SUSPENDED
    const suspended = await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'SUSPENDED',
        reason: 'Temporary hold pending quality re-audit for batch discrepancy',
      },
      employee2Id.toString(),
    )

    expect(suspended.status).toBe('SUSPENDED')

    // Transition SUSPENDED -> BLOCKED
    const blocked = await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'BLOCKED',
        reason: 'Severe statutory compliance breach and counterfeit material detection',
      },
      employee2Id.toString(),
    )

    expect(blocked.status).toBe('BLOCKED')
  })

  it('6. Enforces database immutability: Rejects UPDATE or DELETE on supplier_status_history', async () => {
    const supplier = await supplierService.createSupplier({
      companyId: companyId.toString(),
      code: `SUP-IMMUTABLE-${suffix}`,
      name: `Immutability Test Vendor ${suffix}`,
    })

    await supplierService.transitionStatus(
      {
        supplierId: supplier.id,
        toStatus: 'PENDING_APPROVAL',
        reason: 'Test immutability transition',
      },
      employee1Id.toString(),
    )

    const historyRecord = await prisma.supplierStatusHistory.findFirstOrThrow({
      where: { supplierId: BigInt(supplier.id) },
    })

    // Attempt direct UPDATE on status history
    await expect(
      prisma.supplierStatusHistory.update({
        where: { id: historyRecord.id },
        data: { reason: 'Tampered reason' },
      }),
    ).rejects.toThrow(/append-only/i)

    // Attempt direct DELETE on status history
    await expect(
      prisma.supplierStatusHistory.delete({
        where: { id: historyRecord.id },
      }),
    ).rejects.toThrow(/append-only/i)
  })
})

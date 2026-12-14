import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockTransaction,
  mockSupplierFindFirstOrThrow,
  mockPurchaseOrderFindMany,
  mockPurchaseReceiptFindMany,
  mockAuditLogSecurityEvent,
} = vi.hoisted(() => ({
  mockTransaction: vi.fn(),
  mockSupplierFindFirstOrThrow: vi.fn(),
  mockPurchaseOrderFindMany: vi.fn(),
  mockPurchaseReceiptFindMany: vi.fn(),
  mockAuditLogSecurityEvent: vi.fn(),
}))

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validatorFn: ((input: unknown) => unknown) | undefined
    const builder = {
      validator(fn: (input: unknown) => unknown) {
        validatorFn = fn
        return builder
      },
      handler(fn: (ctx: { data: any }) => Promise<unknown>) {
        return async (opts?: { data?: unknown }) => {
          const data = validatorFn ? validatorFn(opts?.data) : opts?.data
          return fn({ data })
        }
      },
    }
    return builder
  },
}))

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    $transaction: mockTransaction,
    supplier: { findFirstOrThrow: mockSupplierFindFirstOrThrow },
    purchaseOrder: { findMany: mockPurchaseOrderFindMany },
    purchaseReceipt: { findMany: mockPurchaseReceiptFindMany },
  },
}))

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(),
}))

vi.mock('@/modules/suppliers/services/supplier-audit.service', () => ({
  SupplierAuditService: class {
    logSecurityEvent = mockAuditLogSecurityEvent
  },
}))

import { resolveTransitionStatusPermission } from '@/modules/suppliers/api/suppliers.api'
import { UpdateSupplierRequestSchema } from '@/modules/suppliers/schemas/supplier.schema'
import { UpdateSupplierAddressRequestSchema } from '@/modules/suppliers/schemas/supplier-address.schema'
import { UpdateSupplierContactRequestSchema } from '@/modules/suppliers/schemas/supplier-contact.schema'
import {
  assertCompanyScopedFilePath,
  computeSupplierComplianceSummary,
} from '@/modules/suppliers/services/supplier-document.service'
import { SupplierEvaluationService } from '@/modules/suppliers/services/supplier-evaluation.service'
import { escapeCsvCell } from '@/modules/suppliers/services/supplier-reports.service'
import { ComplianceStatus } from '@/modules/suppliers/types/supplier.types'
import { parseBigIntId } from '@/modules/suppliers/utils/supplier-auth.server'

describe('Suppliers Module Security, Schema, & Business Logic Remediation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('parseBigIntId parses valid positive IDs and rejects invalid values', () => {
    expect(parseBigIntId('42', 'supplierId')).toBe(42n)
    expect(parseBigIntId(99, 'supplierId')).toBe(99n)
    expect(parseBigIntId(7n, 'supplierId')).toBe(7n)

    for (const bad of ['0', '-5', 'abc', '12.34', '', null, undefined, 0, -1, 1.5, 0n]) {
      expect(() => parseBigIntId(bad as any, 'supplierId')).toThrow(/Invalid supplierId/)
    }
  })

  it('Zod update schemas omit optional fields without injecting default values', () => {
    const supplierPatch = UpdateSupplierRequestSchema.parse({
      id: '10',
      name: 'Updated Name',
    })
    expect(supplierPatch).toEqual({ id: '10', name: 'Updated Name' })
    expect('supplierType' in supplierPatch).toBe(false)
    expect('paymentMode' in supplierPatch).toBe(false)
    expect('creditLimit' in supplierPatch).toBe(false)
    expect('isActive' in supplierPatch).toBe(false)

    const contactPatch = UpdateSupplierContactRequestSchema.parse({
      id: '20',
      name: 'Jane Doe',
      isActive: false,
    })
    expect(contactPatch).toEqual({ id: '20', name: 'Jane Doe', isActive: false })
    expect('isPrimary' in contactPatch).toBe(false)

    const addressPatch = UpdateSupplierAddressRequestSchema.parse({
      id: '30',
      city: 'Cairo',
    })
    expect(addressPatch).toEqual({ id: '30', city: 'Cairo' })
    expect('isDefault' in addressPatch).toBe(false)
  })

  it('assertCompanyScopedFilePath enforces company prefix and blocks traversal', () => {
    expect(assertCompanyScopedFilePath(5n, '5/10/doc.pdf')).toBe('5/10/doc.pdf')
    expect(() => assertCompanyScopedFilePath(5n, '6/10/doc.pdf')).toThrow(/FORBIDDEN/)
    expect(() => assertCompanyScopedFilePath(5n, '5/../6/doc.pdf')).toThrow(
      /Invalid document storage path/,
    )
    expect(() => assertCompanyScopedFilePath(5n, '/5/10/doc.pdf')).toThrow(
      /Invalid document storage path/,
    )
    expect(() => assertCompanyScopedFilePath(5n, '5\\10\\doc.pdf')).toThrow(
      /Invalid document storage path/,
    )
  })

  it('computeSupplierComplianceSummary treats REJECTED mandatory as NON_COMPLIANT and expired mandatory as EXPIRED_DOCUMENTS', () => {
    const future = new Date(Date.now() + 86_400_000 * 60)
    const past = new Date(Date.now() - 86_400_000 * 5)

    const rejectedMandatory = computeSupplierComplianceSummary([
      { expirationDate: future, verificationStatus: 'REJECTED', isMandatory: true },
    ])
    expect(rejectedMandatory.complianceStatus).toBe(ComplianceStatus.NON_COMPLIANT)

    const expiredMandatory = computeSupplierComplianceSummary([
      { expirationDate: past, verificationStatus: 'VERIFIED', isMandatory: true },
    ])
    expect(expiredMandatory.complianceStatus).toBe(ComplianceStatus.EXPIRED_DOCUMENTS)
    expect(expiredMandatory.hasExpiredMandatory).toBe(true)

    const compliant = computeSupplierComplianceSummary([
      { expirationDate: future, verificationStatus: 'VERIFIED', isMandatory: true },
    ])
    expect(compliant.complianceStatus).toBe(ComplianceStatus.COMPLIANT)

    const pending = computeSupplierComplianceSummary([
      { expirationDate: future, verificationStatus: 'PENDING', isMandatory: true },
    ])
    expect(pending.complianceStatus).toBe(ComplianceStatus.PENDING)
  })

  it('escapeCsvCell neutralizes spreadsheet formula injection and applies RFC-4180 quoting', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"')
    expect(escapeCsvCell('+1234')).toBe('"\'+1234"')
    expect(escapeCsvCell('-999')).toBe('"\'-999"')
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"')
    expect(escapeCsvCell('  =1+1')).toBe('"\'  =1+1"')
    expect(escapeCsvCell('Acme "Supply" Co')).toBe('"Acme ""Supply"" Co"')
    expect(escapeCsvCell(null)).toBe('""')
  })

  it('resolveTransitionStatusPermission requires suspend permission for both SUSPENDED and BLOCKED', () => {
    expect(resolveTransitionStatusPermission('ACTIVE')).toBe('suppliers.supplier.approve')
    expect(resolveTransitionStatusPermission('SUSPENDED')).toBe('suppliers.supplier.suspend')
    expect(resolveTransitionStatusPermission('BLOCKED')).toBe('suppliers.supplier.suspend')
    expect(resolveTransitionStatusPermission('INACTIVE')).toBe('suppliers.supplier.edit')
    expect(resolveTransitionStatusPermission('PENDING_APPROVAL')).toBe('suppliers.supplier.edit')
  })

  it('SupplierEvaluationService.saveAutomatedScorecard blocks insufficient history and saves valid EvaluationCategory enums', async () => {
    const service = new SupplierEvaluationService()
    const period = {
      periodStart: new Date('2026-01-01'),
      periodEnd: new Date('2026-03-31'),
    }

    mockSupplierFindFirstOrThrow.mockResolvedValue({ id: 10n, companyId: 7n })
    mockPurchaseOrderFindMany.mockResolvedValue([])
    mockPurchaseReceiptFindMany.mockResolvedValue([])

    await expect(service.saveAutomatedScorecard(10n, 7n, period, 99n)).rejects.toThrow(
      /Insufficient purchase receipt history/,
    )
    expect(mockTransaction).not.toHaveBeenCalled()

    const deliveryDate = new Date('2026-02-01')
    mockPurchaseOrderFindMany.mockResolvedValue([
      {
        id: 1n,
        expectedDeliveryDate: deliveryDate,
        lines: [{ orderedBaseQuantity: 10, receivedBaseQuantity: 10 }],
      },
      {
        id: 2n,
        expectedDeliveryDate: deliveryDate,
        lines: [{ orderedBaseQuantity: 10, receivedBaseQuantity: 10 }],
      },
      {
        id: 3n,
        expectedDeliveryDate: deliveryDate,
        lines: [{ orderedBaseQuantity: 10, receivedBaseQuantity: 10 }],
      },
    ])
    mockPurchaseReceiptFindMany.mockResolvedValue([
      {
        id: 101n,
        receivedDate: deliveryDate,
        purchaseOrder: { expectedDeliveryDate: deliveryDate },
        lines: [{ receivedQuantity: 10, inspectionStatus: 'PASSED' }],
      },
      {
        id: 102n,
        receivedDate: deliveryDate,
        purchaseOrder: { expectedDeliveryDate: deliveryDate },
        lines: [{ receivedQuantity: 10, inspectionStatus: 'PASSED' }],
      },
      {
        id: 103n,
        receivedDate: deliveryDate,
        purchaseOrder: { expectedDeliveryDate: deliveryDate },
        lines: [{ receivedQuantity: 10, inspectionStatus: 'PASSED' }],
      },
    ])

    let capturedCreateData: any
    mockTransaction.mockImplementation(async (callback: (tx: any) => Promise<any>) => {
      const tx = {
        supplierEvaluation: {
          create: vi.fn(async ({ data }: { data: any }) => {
            capturedCreateData = data
            return {
              id: 500n,
              supplierId: 10n,
              periodStart: period.periodStart,
              periodEnd: period.periodEnd,
              evaluationType: 'AUTOMATED',
              overallScore: data.overallScore,
              grade: data.grade,
              status: 'APPROVED',
              evaluatorEmployee: { id: 99n, fullName: 'Auditor' },
              approvedByEmployee: { id: 99n, fullName: 'Auditor' },
              completedAt: new Date(),
              notes: data.notes,
              createdAt: new Date(),
              items: data.items.create.map((item: any, i: number) => ({
                id: BigInt(i + 1),
                ...item,
              })),
            }
          }),
        },
        supplier: {
          update: vi.fn().mockResolvedValue({}),
        },
      }
      return callback(tx)
    })

    const saved = await service.saveAutomatedScorecard(10n, 7n, period, 99n)
    expect(saved.evaluationType).toBe('AUTOMATED')
    expect(capturedCreateData.items.create.map((i: any) => i.category)).toEqual([
      'DELIVERY',
      'QUALITY',
      'FULFILLMENT',
      'PRICING',
      'SERVICE',
    ])
    expect(mockAuditLogSecurityEvent).toHaveBeenCalledTimes(1)
  })
})

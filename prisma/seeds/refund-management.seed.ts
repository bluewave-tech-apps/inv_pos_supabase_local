/**
 * Idempotent Seed Script for Refund Management (T071):
 *   - 7 Default Bilingual Refund Reasons (`Customer Changed Mind`, `Wrong Product`,
 *     `Damaged Product`, `Defective Product`, `Incorrect Order`, `Delivery Issue`, `Other`)
 *   - Default Company RefundPolicy + RefundPolicyRule
 */

import { prisma } from '../../src/lib/db/prisma'
import { refundPolicyService } from '../../src/modules/refunds/services/refund-policy.service'

export const DEFAULT_REFUND_REASONS = [
  {
    code: 'CUSTOMER_CHANGED_MIND',
    nameEn: 'Customer Changed Mind',
    nameAr: 'تغيير رأي العميل',
    description: 'Customer returned unopened/unused item within return window',
    requiresApproval: false,
    requiresPhysicalReturn: true,
    requiresInspection: true,
    sortOrder: 1,
  },
  {
    code: 'WRONG_PRODUCT',
    nameEn: 'Wrong Product',
    nameAr: 'منتج خاطئ',
    description: 'Wrong product or SKU supplied compared to customer order',
    requiresApproval: false,
    requiresPhysicalReturn: true,
    requiresInspection: true,
    sortOrder: 2,
  },
  {
    code: 'DAMAGED_PRODUCT',
    nameEn: 'Damaged Product',
    nameAr: 'منتج تالف',
    description: 'Physical damage discovered at delivery or unboxing',
    requiresApproval: true,
    requiresPhysicalReturn: true,
    requiresInspection: true,
    sortOrder: 3,
  },
  {
    code: 'DEFECTIVE_PRODUCT',
    nameEn: 'Defective Product',
    nameAr: 'منتج معيب',
    description: 'Manufacturing or functional defect eligible for supplier claim',
    requiresApproval: true,
    requiresPhysicalReturn: true,
    requiresInspection: true,
    sortOrder: 4,
  },
  {
    code: 'INCORRECT_ORDER',
    nameEn: 'Incorrect Order',
    nameAr: 'طلب غير صحيح',
    description: 'Order entry or billing discrepancy requiring partial/full reversal',
    requiresApproval: true,
    requiresPhysicalReturn: false,
    requiresInspection: false,
    sortOrder: 5,
  },
  {
    code: 'DELIVERY_ISSUE',
    nameEn: 'Delivery Issue',
    nameAr: 'مشكلة في التوصيل',
    description: 'Carrier loss, delay, or missed delivery SLA',
    requiresApproval: true,
    requiresPhysicalReturn: false,
    requiresInspection: false,
    sortOrder: 6,
  },
  {
    code: 'OTHER',
    nameEn: 'Other',
    nameAr: 'أخرى',
    description: 'Other exception reason specified in operator notes',
    requiresApproval: true,
    requiresPhysicalReturn: true,
    requiresInspection: true,
    sortOrder: 7,
  },
] as const

export async function seedRefundManagementDefaults(companyId: bigint, actorEmployeeId?: bigint) {
  for (const r of DEFAULT_REFUND_REASONS) {
    await refundPolicyService.upsertReason(companyId, {
      ...r,
      isActive: true,
    })
  }

  let creatorId = actorEmployeeId
  if (!creatorId) {
    const anyEmp = await prisma.employee.findFirst({
      where: { primaryBranch: { companyId } },
      select: { id: true },
    })
    if (!anyEmp) {
      return { reasonsSeeded: DEFAULT_REFUND_REASONS.length, policySeeded: false }
    }
    creatorId = anyEmp.id
  }

  const existingDefault = await prisma.refundPolicy.findFirst({
    where: { companyId, policyCode: 'DEFAULT_STANDARD_POLICY' },
    select: { id: true },
  })
  if (!existingDefault) {
    await refundPolicyService.upsertPolicy(companyId, creatorId, {
      policyCode: 'DEFAULT_STANDARD_POLICY',
      nameEn: 'Standard Company Refund Policy',
      nameAr: 'سياسة الاسترداد القياسية للشركة',
      description: 'Default 14-day return window with inspection and multi-method refund support.',
      isDefault: true,
      isActive: true,
      rules: [
        {
          branchId: null,
          maxReturnDays: 14,
          maxAmountWithoutApproval: '100.0000',
          approvalLevelsRequired: 1,
          allowSelfApproval: false,
          allowRefundWithoutInvoice: false,
          allowRefundWithoutReturn: false,
          requireReturnInspection: true,
          allowSplitRefundPayments: true,
          allowedPaymentMethods: [
            'CASH',
            'CARD',
            'MOBILE_WALLET',
            'BANK_TRANSFER',
            'STORE_CREDIT',
            'GIFT_CARD',
          ],
          promotionClawbackMode: 'PROPORTIONAL_ALLOCATION',
          priority: 100,
          isActive: true,
        },
      ],
    })
  }

  return { reasonsSeeded: DEFAULT_REFUND_REASONS.length, policySeeded: true }
}

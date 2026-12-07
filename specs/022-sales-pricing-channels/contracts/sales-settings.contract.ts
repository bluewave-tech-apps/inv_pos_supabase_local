/**
 * Sales Settings, Override Policies, Customer Pricing, Minimum Price & Audit Contracts
 * Feature: 022-sales-pricing-channels
 */

export type OverridePolicyScopeType =
  | 'COMPANY'
  | 'SALES_CHANNEL'
  | 'ROLE'
  | 'USER'
  | 'PRODUCT_CATEGORY'
  | 'PRODUCT'
  | 'PRODUCT_VARIANT'

export interface PriceOverridePolicyDTO {
  id: string
  companyId: string
  scopeType: OverridePolicyScopeType
  salesChannelId?: string | null
  roleId?: string | null
  employeeId?: string | null
  categoryId?: string | null
  productId?: string | null
  productVariantId?: string | null
  maxDiscountPercent: string
  maxAbsoluteReduction?: string | null
  allowPriceIncrease: boolean
  allowPriceDecrease: boolean
  isHardCap: boolean
  requireReason: boolean
  requireApprovalAboveLimit: boolean
  approvalPolicyId?: string | null
  validFrom: string
  validTo?: string | null
  isActive: boolean
}

export interface CustomerPricingRuleDTO {
  id: string
  companyId: string
  customerId?: string | null
  customerGroupId?: string | null
  priceListId?: string | null
  salesChannelId?: string | null
  productId: string
  productVariantId?: string | null
  unitOfMeasureId: string
  currencyId: number
  pricingMethod: 'FIXED_PRICE' | 'PERCENT_DISCOUNT' | 'FIXED_DISCOUNT'
  fixedPrice?: string | null
  discountPercent?: string | null
  discountAmount?: string | null
  minQuantity: string
  maxQuantity?: string | null
  priority: number
  validFrom: string
  validTo?: string | null
  approvalStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'
  versionNumber: number
  isActive: boolean
}

export interface MinimumSellingPriceDTO {
  id: string
  companyId: string
  productId: string
  productVariantId?: string | null
  salesChannelId?: string | null
  unitOfMeasureId: string
  currencyId: number
  minSellingPrice: string
  allowVariantOverride: boolean
  requiresApprovalBelow: boolean
  approvalPolicyId?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  isActive: boolean
}

export type PriceAuditEventType =
  | 'MANUAL_PRICE_INCREASE'
  | 'MANUAL_PRICE_DECREASE'
  | 'DISCOUNT_OVERRIDE'
  | 'MINIMUM_PRICE_VIOLATION'
  | 'APPROVAL_REQUESTED'
  | 'APPROVAL_GRANTED'
  | 'APPROVAL_REJECTED'
  | 'PRICE_RECALCULATION'
  | 'CUSTOMER_PRICING_APPLIED'
  | 'PROMOTION_APPLIED'
  | 'PROMOTION_REMOVED'
  | 'PRICING_RULE_CHANGED'

export interface PriceChangeAuditFilterInput {
  dateFrom?: string
  dateTo?: string
  actorEmployeeId?: string
  roleId?: string
  productId?: string
  customerId?: string
  salesChannelId?: string
  salesOrderId?: string
  salesInvoiceId?: string
  eventType?: PriceAuditEventType
  approvalStatus?: string
  page?: number
  pageSize?: number
}

export interface PriceChangeAuditEntryDTO {
  id: string
  eventType: PriceAuditEventType
  actorEmployeeId: string
  actorName: string
  actorRoleContext: string[]
  salesChannelId?: string | null
  salesChannelCode?: string | null
  customerId?: string | null
  productId?: string | null
  productVariantId?: string | null
  salesOrderId?: string | null
  salesOrderLineId?: string | null
  salesInvoiceId?: string | null
  originalReferencePrice?: string | null
  previousPrice?: string | null
  requestedPrice?: string | null
  approvedPrice?: string | null
  finalPrice?: string | null
  discountPercent?: string | null
  minimumSellingPrice?: string | null
  overrideReason?: string | null
  approvalRequestId?: string | null
  approverEmployeeId?: string | null
  approverName?: string | null
  correlationId: string
  createdAt: string
}

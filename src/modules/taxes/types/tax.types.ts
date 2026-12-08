/**
 * Centralized Tax Management & Engine Types
 * Feature: 023-tax-management-module
 * Implements contracts from specs/023-tax-management-module/contracts/tax-engine.contract.ts
 * and tax-management.contract.ts.
 */

export type TaxCalculationMethod = 'PERCENTAGE' | 'FIXED'
export type TaxAssignmentMode = 'INHERIT' | 'OVERRIDE'
export type TaxPricingMode = 'EXCLUSIVE' | 'INCLUSIVE'
export type TaxRoundingMethod = 'HALF_UP' | 'HALF_EVEN' | 'UP' | 'DOWN'
export type TaxRoundingLevel = 'LINE' | 'DOCUMENT_TAX_SUMMARY'
export type TaxZeroValueFixedPolicy = 'WAIVE' | 'APPLY'
export type TaxRuleActionType =
  | 'ADD_TAX'
  | 'REPLACE_TAXES'
  | 'EXEMPT_TAX'
  | 'EXEMPT_ALL'
  | 'OVERRIDE_RATE'
export type TaxRuleConflictPolicy =
  | 'USE_HIGHEST_PRIORITY'
  | 'COMBINE'
  | 'STOP_ON_FIRST_MATCH'
  | 'FAIL_ON_CONFLICT'
export type TaxApprovalStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVOKED'
export type TaxExemptionScope = 'ALL_TAXES' | 'SPECIFIC_TAX' | 'TAX_CATEGORY'
export type TaxTransactionType = 'POS_SALE' | 'SALES_ORDER' | 'SALES_INVOICE' | 'RETURN'

export type TaxAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DEACTIVATE'
  | 'RATE_ADD'
  | 'RATE_UPDATE'
  | 'GROUP_UPDATE'
  | 'ASSIGNMENT_UPDATE'
  | 'RULE_CREATE'
  | 'RULE_UPDATE'
  | 'RULE_APPROVE'
  | 'RULE_REJECT'
  | 'EXEMPTION_CREATE'
  | 'EXEMPTION_APPROVE'
  | 'EXEMPTION_REJECT'
  | 'EXEMPTION_REVOKE'
  | 'SETTINGS_UPDATE'
  | 'OVERRIDE_REQUEST'
  | 'OVERRIDE_APPROVE'
  | 'OVERRIDE_REJECT'

// ============================================================================
// 1. TaxResolutionService DTOs
// ============================================================================

export interface TaxResolutionContext {
  companyId: string
  productId: string
  productVariantId?: string | null
  productCategoryId?: string | null
  transactionDate: string // YYYY-MM-DD
  currencyCode: string
  customerId?: string | null
  customerGroupId?: string | null
  salesChannelId?: string | null
  branchId?: string | null
  transactionType: TaxTransactionType
  linePreTaxOrInputAmount?: string | null
}

export interface ResolvedTaxItem {
  taxId: string
  taxRateId: string | null
  taxGroupId: string | null
  taxRuleId: string | null
  taxExemptionId: string | null
  taxCode: string
  taxName: string
  taxTypeCode: string
  taxCategoryId: number
  calculationMethod: TaxCalculationMethod
  rate: string
  fixedAmount: string | null
  isCompound: boolean
  calculationSequence: number
  effectiveFrom: string | null
  effectiveTo: string | null
  source: 'PRODUCT' | 'VARIANT_OVERRIDE' | 'TAX_GROUP' | 'TAX_RULE' | 'COMPANY_DEFAULT'
  isExempt: boolean
  exemptionCertificateNumber?: string | null
}

export interface TaxResolutionResult {
  assignmentMode: TaxAssignmentMode
  inheritedTaxes: ResolvedTaxItem[]
  variantOverrideTaxes: ResolvedTaxItem[]
  effectiveTaxes: ResolvedTaxItem[]
  appliedRules: Array<{
    ruleId: string
    code: string
    name: string
    actionType: TaxRuleActionType
    priority: number
  }>
  appliedExemptions: Array<{
    exemptionId: string
    certificateNumber: string
    scope: TaxExemptionScope
  }>
  warnings: string[]
}

// ============================================================================
// 2. TaxRuleEvaluationService DTOs
// ============================================================================

export interface TaxRuleConditions {
  productIds?: string[]
  variantIds?: string[]
  categoryIds?: string[]
  customerIds?: string[]
  customerGroupIds?: string[]
  salesChannelIds?: string[]
  branchIds?: string[]
  transactionTypes?: TaxTransactionType[]
  minLineAmount?: string
  maxLineAmount?: string
  requiresExemptionCertificate?: boolean
}

export interface TaxRuleEvaluationContext {
  companyId: string
  productId: string
  productVariantId?: string | null
  productCategoryId?: string | null
  customerId?: string | null
  customerGroupId?: string | null
  salesChannelId?: string | null
  branchId?: string | null
  transactionType: TaxTransactionType
  transactionDate: string
  lineAmount?: string | null
  hasActiveExemptionCertificate?: boolean
}

// ============================================================================
// 3. TaxCalculationService & TaxRoundingService DTOs
// ============================================================================

export interface TaxRoundingConfig {
  roundingMethod: TaxRoundingMethod
  roundingPrecision: number // 0..4
  roundingLevel: TaxRoundingLevel
}

export interface TaxCalculationLineInput {
  lineId: string
  productId: string
  productVariantId?: string | null
  productCategoryId?: string | null
  quantity: string
  unitPrice: string
  lineDiscountAmount?: string
  pricingModeOverride?: TaxPricingMode | null
  isGiftLine?: boolean
  manualTaxOverride?: {
    approvalId: string
    overrideTaxRate?: string | null
    overrideTaxAmount?: string | null
    reason: string
  } | null
}

export interface TaxCalculationRequest {
  companyId: string
  transactionDate: string
  transactionType: TaxTransactionType
  currencyCode: string
  customerId?: string | null
  customerGroupId?: string | null
  salesChannelId?: string | null
  branchId?: string | null
  orderLevelDiscountAmount?: string
  lines: TaxCalculationLineInput[]
}

export interface TaxLineBreakdownItem {
  taxId: string | null
  taxRateId: string | null
  taxGroupId: string | null
  taxRuleId: string | null
  taxExemptionId: string | null
  taxCode: string
  taxName: string
  taxTypeCode: string
  appliedRate: string
  fixedAmount: string | null
  calculationMethod: TaxCalculationMethod
  isCompound: boolean
  calculationSequence: number
  pricingMode: TaxPricingMode
  currencyCode: string
  taxableAmount: string
  taxAmount: string
  exemptedAmount: string
  isExempt: boolean
}

export interface TaxCalculationLineResult {
  lineId: string
  productId: string
  productVariantId: string | null
  assignmentMode: TaxAssignmentMode
  pricingMode: TaxPricingMode
  quantity: string
  unitPrice: string
  grossLineAmount: string
  lineDiscountAmount: string
  allocatedOrderDiscountAmount: string
  totalDiscountAmount: string
  taxableAmount: string
  taxAmount: string
  exemptedTaxAmount: string
  lineTotal: string
  effectiveTaxRatePercent: string
  taxes: TaxLineBreakdownItem[]
}

export interface TaxDocumentSummaryItem {
  taxId: string | null
  taxCode: string
  taxName: string
  taxTypeCode: string
  appliedRate: string
  calculationMethod: TaxCalculationMethod
  isCompound: boolean
  taxableAmount: string
  taxAmount: string
  exemptedAmount: string
}

export interface TaxCalculationResult {
  calculationVersion: string
  companyId: string
  currencyCode: string
  transactionDate: string
  subtotal: string
  taxableSubtotal: string
  lineDiscountTotal: string
  orderDiscountTotal: string
  discountTotal: string
  taxTotal: string
  exemptedTaxTotal: string
  grandTotal: string
  roundingConfig: TaxRoundingConfig
  lines: TaxCalculationLineResult[]
  taxSummary: TaxDocumentSummaryItem[]
}

// ============================================================================
// 4. TaxSnapshotService & Refund Reversal DTOs
// ============================================================================

export type TaxSnapshotDocumentType =
  | 'SALES_ORDER'
  | 'SALES_INVOICE'
  | 'POS_INVOICE'
  | 'SALES_RETURN'
  | 'REFUND'

export interface PersistTaxSnapshotsInput {
  companyId: string
  documentType: TaxSnapshotDocumentType
  currencyCode: string
  calculationVersion: string
  lockSnapshots: boolean
  lines: Array<{
    salesOrderLineId?: string | null
    salesInvoiceLineId?: string | null
    lineResult: TaxCalculationLineResult
  }>
}

export interface RefundTaxReversalInput {
  companyId: string
  salesInvoiceLineId: string
  originalSoldQuantity: string
  returnQuantity: string
  salesReturnLineId?: string | null
  refundItemId?: string | null
}

export interface RefundTaxReversalComponent {
  sourceSnapshotId: string
  taxId: string | null
  taxCode: string
  taxName: string
  taxTypeCode: string
  appliedRate: string
  calculationMethod: TaxCalculationMethod
  isCompound: boolean
  calculationSequence: number
  pricingMode: TaxPricingMode
  reversedTaxableAmount: string
  reversedTaxAmount: string
}

export interface RefundTaxReversalResult {
  salesInvoiceLineId: string
  pricingMode: TaxPricingMode
  totalReversedTaxableAmount: string
  totalReversedTaxAmount: string
  components: RefundTaxReversalComponent[]
}

export interface TaxEventBreakdownPayload {
  calculationVersion: string
  currencyCode: string
  totalTaxAmount: string
  totalExemptedAmount: string
  isReversal: boolean
  components: Array<{
    taxId: string | null
    taxCode: string
    taxName: string
    taxableAmount: string
    taxAmount: string
  }>
}

// ============================================================================
// 5. Tax Management CRUD, Settings, Overrides, Reports & Audit DTOs
// ============================================================================

export interface CreateTaxDto {
  code: string
  name: string
  description?: string | null
  taxTypeId: number
  taxCategoryId: number
  jurisdictionId?: string | null
  calculationMethod: TaxCalculationMethod
  isCompound: boolean
  calculationSequence: number
  isActive?: boolean
  initialRate?: {
    rate: string
    fixedAmount?: string | null
    currencyId?: number | null
    effectiveFrom: string
    effectiveTo?: string | null
    notes?: string | null
  }
}

export interface UpdateTaxDto {
  code?: string
  name?: string
  description?: string | null
  taxTypeId?: number
  taxCategoryId?: number
  jurisdictionId?: string | null
  calculationMethod?: TaxCalculationMethod
  isCompound?: boolean
  calculationSequence?: number
  isActive?: boolean
}

export interface CreateTaxRateDto {
  taxId: string
  rate: string
  fixedAmount?: string | null
  currencyId?: number | null
  effectiveFrom: string
  effectiveTo?: string | null
  notes?: string | null
  isActive?: boolean
}

export interface UpdateTaxRateDto {
  rate?: string
  fixedAmount?: string | null
  currencyId?: number | null
  effectiveFrom?: string
  effectiveTo?: string | null
  notes?: string | null
  isActive?: boolean
}

export interface UpsertTaxGroupDto {
  code: string
  name: string
  description?: string | null
  isActive?: boolean
  items: Array<{
    taxId: string
    sequence: number
    isActive?: boolean
  }>
}

export interface UpsertTaxRuleDto {
  code: string
  name: string
  description?: string | null
  priority: number
  actionType: TaxRuleActionType
  targetTaxId?: string | null
  targetTaxGroupId?: string | null
  overrideRate?: string | null
  overrideFixedAmount?: string | null
  conditions: TaxRuleConditions
  effectiveFrom: string
  effectiveTo?: string | null
  isActive?: boolean
  submitForApproval?: boolean
}

export interface UpsertTaxExemptionDto {
  customerId?: string | null
  customerGroupId?: string | null
  certificateNumber: string
  exemptionScope: TaxExemptionScope
  taxId?: string | null
  taxCategoryId?: number | null
  validFrom: string
  validTo?: string | null
  reason: string
}

export interface SaveProductTaxAssignmentsDto {
  assignments: Array<{
    taxId?: string | null
    taxGroupId?: string | null
    priority: number
    isActive: boolean
  }>
}

export interface SaveVariantTaxAssignmentsDto {
  taxAssignmentMode: TaxAssignmentMode
  assignments: Array<{
    taxId?: string | null
    taxGroupId?: string | null
    priority: number
    isActive: boolean
  }>
}

export interface UpdateTaxSettingsDto {
  defaultPricingMode: TaxPricingMode
  roundingMethod: TaxRoundingMethod
  roundingPrecision: number
  roundingLevel: TaxRoundingLevel
  zeroValueFixedTaxPolicy: TaxZeroValueFixedPolicy
  ruleConflictPolicy: TaxRuleConflictPolicy
  allowManualTaxOverride: boolean
  requireOverrideApproval: boolean
  requireExemptionApproval: boolean
  allowSelfApprovalExemption: boolean
  allowSelfApprovalOverride: boolean
  defaultTaxGroupId?: string | null
}

export interface TaxSettingsDto extends UpdateTaxSettingsDto {
  id: string
  companyId: string
  updatedByEmployeeId: string | null
  createdAt: string
  updatedAt: string
}

export interface TaxOverrideRequestDto {
  targetType: 'POS_ACTION' | 'SALES_ORDER'
  salesOrderId?: string | null
  salesOrderLineId?: string | null
  posSessionId?: string | null
  lineId: string
  productId: string
  productVariantId?: string | null
  quantity: string
  unitPrice: string
  overrideTaxRate?: string | null
  overrideTaxAmount?: string | null
  reason: string
}

export interface TaxOverrideDecisionDto {
  targetType: 'POS_ACTION' | 'SALES_ORDER'
  decision: 'APPROVE' | 'REJECT'
  notes?: string | null
}

export interface TaxAuditLogDto {
  id: string
  companyId: string
  actorEmployeeId: string | null
  actorEmployeeName?: string | null
  action: TaxAuditAction
  entityType: string
  entityId: string
  beforeState: unknown
  afterState: unknown
  reason: string | null
  correlationId: string | null
  createdAt: string
}

export type TaxReportType =
  | 'summary'
  | 'by_rate'
  | 'by_product'
  | 'by_category'
  | 'by_branch'
  | 'by_sales_channel'
  | 'exemptions'
  | 'adjustments'
  | 'reconciliation'
  | 'audit_history'

export interface TaxReportFilterDto {
  dateFrom: string
  dateTo: string
  branchId?: string | null
  salesChannelId?: string | null
  taxId?: string | null
  productId?: string | null
  categoryId?: string | null
  customerId?: string | null
  documentType?: string | null
  page?: number
  pageSize?: number
}

export interface TaxReportRowDto {
  key: string
  label: string
  secondaryLabel?: string | null
  transactionCount: number
  taxableAmount: string
  taxCollected: string
  taxRefunded: string
  netTaxPayable: string
  exemptedAmount: string
}

export interface TaxReportResponseDto {
  reportType: TaxReportType
  currencyCode: string
  generatedAt: string
  totals: {
    taxableAmount: string
    taxCollected: string
    taxRefunded: string
    netTaxPayable: string
    exemptedAmount: string
  }
  rows: TaxReportRowDto[]
  totalCount: number
}

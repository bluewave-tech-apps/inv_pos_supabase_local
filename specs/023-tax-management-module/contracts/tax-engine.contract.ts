/**
 * Centralized Tax Calculation Engine Contracts
 * Feature: 023-tax-management-module
 *
 * Defines strict typed DTOs for:
 * - TaxResolutionService
 * - TaxRuleEvaluationService
 * - TaxCalculationService
 * - TaxRoundingService
 * - TaxSnapshotService
 * - TaxValidationService
 *
 * All monetary, quantity, and rate fields are serialized decimal strings
 * computed via Decimal.js (precision 28) and persisted as PostgreSQL NUMERIC.
 */

export type TaxCalculationMethod = 'PERCENTAGE' | 'FIXED';
export type TaxAssignmentMode = 'INHERIT' | 'OVERRIDE';
export type TaxPricingMode = 'EXCLUSIVE' | 'INCLUSIVE';
export type TaxRoundingMethod = 'HALF_UP' | 'HALF_EVEN' | 'UP' | 'DOWN';
export type TaxRoundingLevel = 'LINE' | 'DOCUMENT_TAX_SUMMARY';
export type TaxZeroValueFixedPolicy = 'WAIVE' | 'APPLY';
export type TaxRuleActionType = 'ADD_TAX' | 'REPLACE_TAXES' | 'EXEMPT_TAX' | 'EXEMPT_ALL' | 'OVERRIDE_RATE';
export type TaxRuleConflictPolicy = 'USE_HIGHEST_PRIORITY' | 'COMBINE' | 'STOP_ON_FIRST_MATCH' | 'FAIL_ON_CONFLICT';
export type TaxTransactionType = 'POS_SALE' | 'SALES_ORDER' | 'SALES_INVOICE' | 'RETURN';

// ============================================================================
// 1. TaxResolutionService Contracts
// ============================================================================

export interface TaxResolutionContext {
  companyId: string;
  productId: string;
  productVariantId?: string | null;
  productCategoryId?: string | null;
  transactionDate: string; // YYYY-MM-DD
  currencyCode: string;
  customerId?: string | null;
  customerGroupId?: string | null;
  salesChannelId?: string | null;
  branchId?: string | null;
  transactionType: TaxTransactionType;
  linePreTaxOrInputAmount?: string | null;
}

export interface ResolvedTaxItem {
  taxId: string;
  taxRateId: string | null;
  taxGroupId: string | null;
  taxRuleId: string | null;
  taxExemptionId: string | null;
  taxCode: string;
  taxName: string;
  taxTypeCode: string;
  taxCategoryId: number;
  calculationMethod: TaxCalculationMethod;
  rate: string; // Decimal string percentage (e.g., "14.000000")
  fixedAmount: string | null; // Decimal string in transaction currency
  isCompound: boolean;
  calculationSequence: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  source: 'PRODUCT' | 'VARIANT_OVERRIDE' | 'TAX_GROUP' | 'TAX_RULE' | 'COMPANY_DEFAULT';
  isExempt: boolean;
  exemptionCertificateNumber?: string | null;
}

export interface TaxResolutionResult {
  assignmentMode: TaxAssignmentMode;
  inheritedTaxes: ResolvedTaxItem[];
  variantOverrideTaxes: ResolvedTaxItem[];
  effectiveTaxes: ResolvedTaxItem[];
  appliedRules: Array<{
    ruleId: string;
    code: string;
    name: string;
    actionType: TaxRuleActionType;
    priority: number;
  }>;
  appliedExemptions: Array<{
    exemptionId: string;
    certificateNumber: string;
    scope: 'ALL_TAXES' | 'SPECIFIC_TAX' | 'TAX_CATEGORY';
  }>;
  warnings: string[];
}

// ============================================================================
// 2. TaxRuleEvaluationService Contracts (Strict Non-Executable Conditions)
// ============================================================================

export interface TaxRuleConditions {
  productIds?: string[];
  variantIds?: string[];
  categoryIds?: string[];
  customerIds?: string[];
  customerGroupIds?: string[];
  salesChannelIds?: string[];
  branchIds?: string[];
  transactionTypes?: TaxTransactionType[];
  minLineAmount?: string;
  maxLineAmount?: string;
  requiresExemptionCertificate?: boolean;
}

export interface TaxRuleEvaluationContext {
  companyId: string;
  productId: string;
  productVariantId?: string | null;
  productCategoryId?: string | null;
  customerId?: string | null;
  customerGroupId?: string | null;
  salesChannelId?: string | null;
  branchId?: string | null;
  transactionType: TaxTransactionType;
  transactionDate: string;
  lineAmount?: string | null;
  hasActiveExemptionCertificate?: boolean;
}

// ============================================================================
// 3. TaxCalculationService & TaxRoundingService Contracts
// ============================================================================

export interface TaxRoundingConfig {
  roundingMethod: TaxRoundingMethod;
  roundingPrecision: number; // 0..4
  roundingLevel: TaxRoundingLevel;
}

export interface TaxCalculationLineInput {
  lineId: string;
  productId: string;
  productVariantId?: string | null;
  productCategoryId?: string | null;
  quantity: string;
  unitPrice: string;
  lineDiscountAmount?: string; // Pre-allocated or explicit line discount
  pricingModeOverride?: TaxPricingMode | null; // e.g., from PriceListVersion.taxInclusive
  isGiftLine?: boolean;
  manualTaxOverride?: {
    approvalId: string;
    overrideTaxRate?: string | null;
    overrideTaxAmount?: string | null;
    reason: string;
  } | null;
}

export interface TaxCalculationRequest {
  companyId: string;
  transactionDate: string; // YYYY-MM-DD
  transactionType: TaxTransactionType;
  currencyCode: string;
  customerId?: string | null;
  customerGroupId?: string | null;
  salesChannelId?: string | null;
  branchId?: string | null;
  orderLevelDiscountAmount?: string; // Allocated proportionally across eligible lines
  lines: TaxCalculationLineInput[];
}

export interface TaxLineBreakdownItem {
  taxId: string | null;
  taxRateId: string | null;
  taxGroupId: string | null;
  taxRuleId: string | null;
  taxExemptionId: string | null;
  taxCode: string;
  taxName: string;
  taxTypeCode: string;
  appliedRate: string;
  fixedAmount: string | null;
  calculationMethod: TaxCalculationMethod;
  isCompound: boolean;
  calculationSequence: number;
  pricingMode: TaxPricingMode;
  currencyCode: string;
  taxableAmount: string;
  taxAmount: string;
  exemptedAmount: string;
  isExempt: boolean;
}

export interface TaxCalculationLineResult {
  lineId: string;
  productId: string;
  productVariantId: string | null;
  assignmentMode: TaxAssignmentMode;
  pricingMode: TaxPricingMode;
  quantity: string;
  unitPrice: string;
  grossLineAmount: string;
  lineDiscountAmount: string;
  allocatedOrderDiscountAmount: string;
  totalDiscountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  exemptedTaxAmount: string;
  lineTotal: string;
  effectiveTaxRatePercent: string;
  taxes: TaxLineBreakdownItem[];
}

export interface TaxDocumentSummaryItem {
  taxId: string | null;
  taxCode: string;
  taxName: string;
  taxTypeCode: string;
  appliedRate: string;
  calculationMethod: TaxCalculationMethod;
  isCompound: boolean;
  taxableAmount: string;
  taxAmount: string;
  exemptedAmount: string;
}

export interface TaxCalculationResult {
  calculationVersion: string; // "1.0"
  companyId: string;
  currencyCode: string;
  transactionDate: string;
  subtotal: string; // Sum of pre-tax gross or net before tax depending on mode; explicit taxableSubtotal also returned
  taxableSubtotal: string;
  lineDiscountTotal: string;
  orderDiscountTotal: string;
  discountTotal: string;
  taxTotal: string;
  exemptedTaxTotal: string;
  grandTotal: string;
  roundingConfig: TaxRoundingConfig;
  lines: TaxCalculationLineResult[];
  taxSummary: TaxDocumentSummaryItem[];
}

// ============================================================================
// 4. TaxSnapshotService & Refund Reversal Contracts
// ============================================================================

export type TaxSnapshotDocumentType =
  | 'SALES_ORDER'
  | 'SALES_INVOICE'
  | 'POS_INVOICE'
  | 'SALES_RETURN'
  | 'REFUND';

export interface PersistTaxSnapshotsInput {
  companyId: string;
  documentType: TaxSnapshotDocumentType;
  currencyCode: string;
  calculationVersion: string;
  lockSnapshots: boolean;
  lines: Array<{
    salesOrderLineId?: string | null;
    salesInvoiceLineId?: string | null;
    lineResult: TaxCalculationLineResult;
  }>;
}

export interface RefundTaxReversalInput {
  companyId: string;
  salesInvoiceLineId: string;
  originalSoldQuantity: string;
  returnQuantity: string;
  salesReturnLineId?: string | null;
  refundItemId?: string | null;
}

export interface RefundTaxReversalComponent {
  sourceSnapshotId: string;
  taxId: string | null;
  taxCode: string;
  taxName: string;
  taxTypeCode: string;
  appliedRate: string;
  calculationMethod: TaxCalculationMethod;
  isCompound: boolean;
  calculationSequence: number;
  pricingMode: TaxPricingMode;
  reversedTaxableAmount: string; // Positive magnitude for math, stored negative in DB reversal rows
  reversedTaxAmount: string; // Positive magnitude for math, stored negative in DB reversal rows
}

export interface RefundTaxReversalResult {
  salesInvoiceLineId: string;
  pricingMode: TaxPricingMode;
  totalReversedTaxableAmount: string;
  totalReversedTaxAmount: string;
  components: RefundTaxReversalComponent[];
}

// ============================================================================
// 5. Outbox Accounting Event Extension Contract
// ============================================================================

export interface TaxEventBreakdownPayload {
  calculationVersion: string;
  currencyCode: string;
  totalTaxAmount: string;
  totalExemptedAmount: string;
  isReversal: boolean;
  components: Array<{
    taxId: string | null;
    taxCode: string;
    taxName: string;
    taxableAmount: string;
    taxAmount: string;
  }>;
}

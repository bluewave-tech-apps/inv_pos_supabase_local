/**
 * Tax Management CRUD, Settings, Reporting & Audit API Contracts
 * Feature: 023-tax-management-module
 *
 * Covers both TanStack Start Server Functions (src/modules/taxes/api/*.server.ts)
 * and REST API Routes (src/routes/api/taxes/**/*.ts).
 */

import type {
  TaxApprovalStatus,
  TaxAssignmentMode,
  TaxCalculationMethod,
  TaxCalculationRequest,
  TaxCalculationResult,
  TaxPricingMode,
  TaxResolutionContext,
  TaxResolutionResult,
  TaxRoundingLevel,
  TaxRoundingMethod,
  TaxRuleActionType,
  TaxRuleConditions,
  TaxRuleConflictPolicy,
  TaxZeroValueFixedPolicy,
} from './tax-engine.contract';

// ============================================================================
// 1. Endpoint Inventory & Required RBAC Permissions
// ============================================================================

export const TAX_API_ENDPOINTS = {
  // Tax Master CRUD
  listTaxes:            { method: 'GET',   path: '/api/taxes',                           permission: 'taxes.view' },
  getTax:               { method: 'GET',   path: '/api/taxes/:taxId',                    permission: 'taxes.view' },
  createTax:            { method: 'POST',  path: '/api/taxes',                           permission: 'taxes.create' },
  updateTax:            { method: 'PATCH', path: '/api/taxes/:taxId',                    permission: 'taxes.update' },
  deactivateTax:        { method: 'POST',  path: '/api/taxes/:taxId/deactivate',         permission: 'taxes.deactivate' },

  // Tax Rate History
  listTaxRates:         { method: 'GET',   path: '/api/taxes/:taxId/rates',              permission: 'tax_rates.view' },
  createTaxRate:        { method: 'POST',  path: '/api/taxes/:taxId/rates',              permission: 'tax_rates.create' },
  updateTaxRate:        { method: 'PATCH', path: '/api/taxes/rates/:rateId',             permission: 'tax_rates.update' },

  // Tax Groups
  listTaxGroups:        { method: 'GET',   path: '/api/taxes/groups',                    permission: 'tax_groups.view' },
  createTaxGroup:       { method: 'POST',  path: '/api/taxes/groups',                    permission: 'tax_groups.manage' },
  updateTaxGroup:       { method: 'PATCH', path: '/api/taxes/groups/:groupId',           permission: 'tax_groups.manage' },

  // Tax Rules
  listTaxRules:         { method: 'GET',   path: '/api/taxes/rules',                     permission: 'tax_rules.view' },
  createTaxRule:        { method: 'POST',  path: '/api/taxes/rules',                     permission: 'tax_rules.create' },
  updateTaxRule:        { method: 'PATCH', path: '/api/taxes/rules/:ruleId',             permission: 'tax_rules.update' },
  decideTaxRule:        { method: 'POST',  path: '/api/taxes/rules/:ruleId/decide',      permission: 'tax_rules.approve' },

  // Tax Exemptions
  listTaxExemptions:    { method: 'GET',   path: '/api/taxes/exemptions',                permission: 'tax_exemptions.view' },
  createTaxExemption:   { method: 'POST',  path: '/api/taxes/exemptions',                permission: 'tax_exemptions.manage' },
  updateTaxExemption:   { method: 'PATCH', path: '/api/taxes/exemptions/:exemptionId',   permission: 'tax_exemptions.manage' },
  decideTaxExemption:   { method: 'POST',  path: '/api/taxes/exemptions/:exemptionId/decide', permission: 'tax_exemptions.approve' },

  // Product & Variant Assignments
  getProductTaxes:      { method: 'GET',   path: '/api/taxes/products/:productId',       permission: 'tax_assignments.view' },
  saveProductTaxes:     { method: 'PUT',   path: '/api/taxes/products/:productId',       permission: 'tax_assignments.manage' },
  getVariantTaxes:      { method: 'GET',   path: '/api/taxes/variants/:variantId',       permission: 'tax_assignments.view' },
  saveVariantTaxes:     { method: 'PUT',   path: '/api/taxes/variants/:variantId',       permission: 'tax_assignments.manage' },

  // Company Tax Settings
  getTaxSettings:       { method: 'GET',   path: '/api/taxes/settings',                  permission: 'tax_settings.view' },
  updateTaxSettings:    { method: 'PUT',   path: '/api/taxes/settings',                  permission: 'tax_settings.update' },

  // Engine Resolution & Calculation
  resolveTaxes:         { method: 'POST',  path: '/api/taxes/resolve',                   permission: 'taxes.calculate' },
  calculateTaxes:       { method: 'POST',  path: '/api/taxes/calculate',                 permission: 'taxes.calculate' },

  // Tax Overrides
  requestTaxOverride:   { method: 'POST',  path: '/api/taxes/overrides/request',         permission: 'tax_override.request' },
  decideTaxOverride:    { method: 'POST',  path: '/api/taxes/overrides/:approvalId/decide', permission: 'tax_override.approve' },

  // Reports & Audit
  getTaxReport:         { method: 'GET',   path: '/api/taxes/reports/:reportType',       permission: 'tax_reports.view' },
  exportTaxReport:      { method: 'POST',  path: '/api/taxes/reports/:reportType/export', permission: 'tax_reports.export' },
  listTaxAuditLogs:     { method: 'GET',   path: '/api/taxes/audit',                     permission: 'tax_audit.view' },
} as const;

// ============================================================================
// 2. Request / Response Contracts
// ============================================================================

export interface CreateTaxDto {
  code: string;
  name: string;
  description?: string | null;
  taxTypeId: number;
  taxCategoryId: number;
  jurisdictionId?: string | null;
  calculationMethod: TaxCalculationMethod;
  isCompound: boolean;
  calculationSequence: number;
  isActive?: boolean;
  initialRate?: {
    rate: string;
    fixedAmount?: string | null;
    currencyId?: number | null;
    effectiveFrom: string;
    effectiveTo?: string | null;
  };
}

export interface CreateTaxRateDto {
  taxId: string;
  rate: string;
  fixedAmount?: string | null;
  currencyId?: number | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  notes?: string | null;
}

export interface UpsertTaxGroupDto {
  code: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  items: Array<{
    taxId: string;
    sequence: number;
    isActive?: boolean;
  }>;
}

export interface UpsertTaxRuleDto {
  code: string;
  name: string;
  description?: string | null;
  priority: number;
  actionType: TaxRuleActionType;
  targetTaxId?: string | null;
  targetTaxGroupId?: string | null;
  overrideRate?: string | null;
  overrideFixedAmount?: string | null;
  conditions: TaxRuleConditions;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive?: boolean;
}

export interface UpsertTaxExemptionDto {
  customerId?: string | null;
  customerGroupId?: string | null;
  certificateNumber: string;
  exemptionScope: 'ALL_TAXES' | 'SPECIFIC_TAX' | 'TAX_CATEGORY';
  taxId?: string | null;
  taxCategoryId?: number | null;
  validFrom: string;
  validTo?: string | null;
  reason: string;
}

export interface SaveProductTaxAssignmentsDto {
  assignments: Array<{
    taxId?: string | null;
    taxGroupId?: string | null;
    priority: number;
    isActive: boolean;
  }>;
}

export interface SaveVariantTaxAssignmentsDto {
  taxAssignmentMode: TaxAssignmentMode;
  assignments: Array<{
    taxId?: string | null;
    taxGroupId?: string | null;
    priority: number;
    isActive: boolean;
  }>;
}

export interface UpdateTaxSettingsDto {
  defaultPricingMode: TaxPricingMode;
  roundingMethod: TaxRoundingMethod;
  roundingPrecision: number;
  roundingLevel: TaxRoundingLevel;
  zeroValueFixedTaxPolicy: TaxZeroValueFixedPolicy;
  ruleConflictPolicy: TaxRuleConflictPolicy;
  allowManualTaxOverride: boolean;
  requireOverrideApproval: boolean;
  requireExemptionApproval: boolean;
  allowSelfApprovalExemption: boolean;
  allowSelfApprovalOverride: boolean;
  defaultTaxGroupId?: string | null;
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
  | 'audit_history';

export interface TaxReportFilterDto {
  dateFrom: string;
  dateTo: string;
  branchId?: string | null;
  salesChannelId?: string | null;
  taxId?: string | null;
  productId?: string | null;
  categoryId?: string | null;
  customerId?: string | null;
  documentType?: string | null;
  page?: number;
  pageSize?: number;
}

export interface TaxReportRowDto {
  key: string;
  label: string;
  secondaryLabel?: string | null;
  transactionCount: number;
  taxableAmount: string;
  taxCollected: string;
  taxRefunded: string;
  netTaxPayable: string;
  exemptedAmount: string;
}

export interface TaxReportResponseDto {
  reportType: TaxReportType;
  currencyCode: string;
  generatedAt: string;
  totals: {
    taxableAmount: string;
    taxCollected: string;
    taxRefunded: string;
    netTaxPayable: string;
    exemptedAmount: string;
  };
  rows: TaxReportRowDto[];
  totalCount: number;
}

export type { TaxCalculationRequest, TaxCalculationResult, TaxResolutionContext, TaxResolutionResult, TaxApprovalStatus };

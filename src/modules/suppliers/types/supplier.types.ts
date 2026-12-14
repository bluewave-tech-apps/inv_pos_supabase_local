/**
 * Supplier Management Domain Types & DTOs
 * Feature: 009-supplier-management
 * @module modules/suppliers/types/supplier.types
 */

// =============================================================================
// SUPPLIER MASTER & LIFECYCLE
// =============================================================================

export const SupplierType = {
  COMPANY: 'COMPANY',
  INDIVIDUAL: 'INDIVIDUAL',
} as const;
export type SupplierType = (typeof SupplierType)[keyof typeof SupplierType];

export const SupplierStatus = {
  DRAFT: 'DRAFT',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  SUSPENDED: 'SUSPENDED',
  BLOCKED: 'BLOCKED',
} as const;
export type SupplierStatus = (typeof SupplierStatus)[keyof typeof SupplierStatus];

export const PaymentMode = {
  CASH: 'CASH',
  CREDIT: 'CREDIT',
  BOTH: 'BOTH',
} as const;
export type PaymentMode = (typeof PaymentMode)[keyof typeof PaymentMode];

export const ComplianceStatus = {
  PENDING: 'PENDING',
  COMPLIANT: 'COMPLIANT',
  NON_COMPLIANT: 'NON_COMPLIANT',
  EXPIRED_DOCUMENTS: 'EXPIRED_DOCUMENTS',
} as const;
export type ComplianceStatus = (typeof ComplianceStatus)[keyof typeof ComplianceStatus];

export interface SupplierCategoryDTO {
  id: string;
  companyId: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  suppliersCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierCategoryRequest {
  companyId: string;
  code: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
}

export interface UpdateSupplierCategoryRequest {
  id: string;
  name?: string;
  description?: string | null;
  isActive?: boolean;
}

export interface CreateSupplierRequest {
  companyId: string;
  code: string;
  name: string;
  legalName?: string | null;
  supplierType?: SupplierType;
  categoryId?: string | null;
  taxNumber?: string | null;
  commercialRegister?: string | null;
  currencyId?: string | null;
  paymentMode?: PaymentMode;
  paymentTerms?: string | null;
  creditLimit?: string;
  creditPeriodDays?: number;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
}

export interface UpdateSupplierRequest extends Partial<CreateSupplierRequest> {
  id: string;
}

export interface TransitionSupplierStatusRequest {
  supplierId: string;
  toStatus: SupplierStatus;
  reason: string;
}

export interface SupplierFilter {
  companyId?: string;
  search?: string;
  status?: SupplierStatus;
  categoryId?: string;
  supplierType?: SupplierType;
  paymentMode?: PaymentMode;
  complianceStatus?: ComplianceStatus;
  currencyId?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'name' | 'code' | 'createdAt' | 'rating' | 'evaluationScore';
  sortOrder?: 'asc' | 'desc';
}

export interface SupplierListItemDTO {
  id: string;
  code: string;
  name: string;
  legalName: string | null;
  supplierType: SupplierType;
  categoryId: string | null;
  categoryName: string | null;
  taxNumber: string | null;
  commercialRegister: string | null;
  status: SupplierStatus;
  complianceStatus: ComplianceStatus;
  paymentMode: PaymentMode;
  creditLimit: string;
  creditPeriodDays: number;
  evaluationScore: number | null;
  evaluationGrade: string | null;
  primaryContactName: string | null;
  primaryContactPhone: string | null;
  primaryContactEmail: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SupplierDetailDTO extends SupplierListItemDTO {
  companyId: string;
  currencyId: string | null;
  currencyCode: string | null;
  paymentTerms: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  rating: number | null;
  creditRating: string | null;
  notes: string | null;
  contactsCount: number;
  addressesCount: number;
  bankAccountsCount: number;
  productsCount: number;
  documentsCount: number;
  activePriceAgreementsCount: number;
  pendingApprovalsCount: number;
}

export interface SupplierStatusHistoryDTO {
  id: string;
  supplierId: string;
  fromStatus: string;
  toStatus: string;
  reason: string;
  changedByEmployeeId: string;
  changedByEmployeeName: string;
  createdAt: string;
}

// =============================================================================
// CONTACTS & ADDRESSES
// =============================================================================

export interface CreateSupplierContactRequest {
  supplierId: string;
  name: string;
  title?: string | null;
  department?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  isPrimary?: boolean;
  notes?: string | null;
}

export interface UpdateSupplierContactRequest extends Partial<CreateSupplierContactRequest> {
  id: string;
  isActive?: boolean;
}

export interface CountryOptionDTO {
  id: number;
  iso2: string;
  name: string;
}

export interface SupplierContactDTO {
  id: string;
  supplierId: string;
  name: string;
  title: string | null;
  department: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  isPrimary: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
}

export type AddressType = 'HEAD_OFFICE' | 'BILLING' | 'DELIVERY' | 'RETURN';

export interface CreateSupplierAddressRequest {
  supplierId: string;
  type: AddressType;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  stateRegion?: string | null;
  postalCode?: string | null;
  countryId: number;
  isDefault?: boolean;
}

export interface UpdateSupplierAddressRequest extends Partial<CreateSupplierAddressRequest> {
  id: string;
}

export interface SupplierAddressDTO {
  id: string;
  supplierId: string;
  type: AddressType;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  stateRegion: string | null;
  postalCode: string | null;
  countryId: number;
  countryName?: string;
  isDefault: boolean;
  createdAt: string;
}

// =============================================================================
// FINANCIALS & BANKING
// =============================================================================

export type BankVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface UpdateSupplierFinancialsRequest {
  supplierId: string;
  paymentMode: PaymentMode;
  creditLimit: string;
  creditPeriodDays: number;
  creditRating?: string | null;
  paymentTerms?: string | null;
}

export interface CreateSupplierBankAccountRequest {
  supplierId: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  iban?: string | null;
  swiftBic?: string | null;
  branchCode?: string | null;
  currencyId?: string | null;
  isPrimary?: boolean;
}

export interface VerifySupplierBankAccountRequest {
  bankAccountId: string;
  decision: 'VERIFIED' | 'REJECTED';
  rejectionReason?: string;
}

export interface SupplierBankAccountDTO {
  id: string;
  supplierId: string;
  bankName: string;
  accountHolder: string;
  accountNumberMasked: string;
  ibanMasked: string | null;
  swiftBic: string | null;
  branchCode: string | null;
  currencyId: string | null;
  currencyCode?: string | null;
  isPrimary: boolean;
  verificationStatus: BankVerificationStatus;
  verifiedByEmployeeName: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface SupplierBankAccountUnmaskedDTO extends SupplierBankAccountDTO {
  accountNumber: string;
  iban: string | null;
}

export interface SupplierFinancialExposureDTO {
  supplierId: string;
  creditLimit: string;
  creditPeriodDays: number;
  totalOpenCommitments: string;
  availableCredit: string;
  isCreditExceeded: boolean;
  creditUtilizationPercent: number;
  unpaidInvoicesTotal: string;
  pendingDeliveriesTotal: string;
}

// =============================================================================
// PRODUCTS & TIERED PRICING
// =============================================================================

export type PriceScheduleStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED';

export interface CreateSupplierProductRequest {
  supplierId: string;
  productId: string;
  variantId?: string | null;
  supplierSku?: string | null;
  supplierBarcode?: string | null;
  purchaseUomId: string;
  minOrderQuantity?: string;
  leadTimeDays?: number;
  isPreferred?: boolean;
  notes?: string | null;
}

export interface UpdateSupplierProductRequest extends Partial<CreateSupplierProductRequest> {
  id: string;
}

export interface SupplierProductDTO {
  id: string;
  supplierId: string;
  productId: string;
  productName: string;
  productSku: string;
  variantId: string | null;
  variantName: string | null;
  supplierSku: string | null;
  supplierBarcode: string | null;
  purchaseUomId: string;
  purchaseUomName: string;
  baseUomName: string;
  uomConversionFactor: string;
  minOrderQuantity: string;
  leadTimeDays: number;
  isPreferred: boolean;
  isActive: boolean;
  currentContractPrice: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PriceBreakInput {
  id?: string;
  minQuantity: string;
  maxQuantity?: string | null;
  unitPrice: string;
}

export interface CreatePriceScheduleRequest {
  supplierProductId: string;
  currencyId: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  priceBreaks: PriceBreakInput[];
}

export interface ApprovePriceScheduleRequest {
  priceScheduleId: string;
  decision: 'APPROVED' | 'REJECTED';
  comments?: string;
}

export interface PriceBreakDTO {
  id: string;
  minQuantity: string;
  maxQuantity: string | null;
  unitPrice: string;
}

export interface SupplierProductPriceDTO {
  id: string;
  supplierProductId: string;
  currencyId: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: PriceScheduleStatus;
  approvedByEmployeeName: string | null;
  approvedAt: string | null;
  isActive: boolean;
  priceBreaks: PriceBreakDTO[];
  createdAt: string;
}

// =============================================================================
// COMPLIANCE DOCUMENTS & ALERTS
// =============================================================================

export type DocumentType =
  | 'COMMERCIAL_REGISTRATION'
  | 'TAX_CARD'
  | 'TAX_CERTIFICATE'
  | 'QUALITY_CERTIFICATE'
  | 'IMPORT_LICENSE'
  | 'CONTRACT'
  | 'BANK_CERTIFICATE'
  | 'OTHER';

export type DocumentVerificationStatus =
  | 'PENDING'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED';

export interface UploadSupplierDocumentRequest {
  supplierId: string;
  documentType: DocumentType;
  documentNumber?: string | null;
  fileName: string;
  fileKey: string;
  mimeType: string;
  fileSizeBytes: number;
  issueDate?: string | null;
  expirationDate?: string | null;
  isMandatory?: boolean;
  notes?: string | null;
}

export interface VerifySupplierDocumentRequest {
  documentId: string;
  decision: 'VERIFIED' | 'REJECTED';
  rejectionReason?: string;
}

export interface SupplierDocumentDTO {
  id: string;
  supplierId: string;
  documentType: DocumentType;
  documentNumber: string | null;
  fileName: string;
  fileKey: string;
  downloadUrl?: string;
  mimeType: string;
  fileSizeBytes: number;
  issueDate: string | null;
  expirationDate: string | null;
  isMandatory: boolean;
  isExpired: boolean;
  daysUntilExpiration: number | null;
  verificationStatus: DocumentVerificationStatus;
  verifiedByEmployeeName: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
  notes: string | null;
  createdAt: string;
}

export interface DocumentExpirationAlertDTO {
  id: string;
  documentId: string;
  supplierId: string;
  supplierName: string;
  documentType: DocumentType;
  alertType: 'EXPIRATION_30D' | 'EXPIRATION_7D' | 'EXPIRATION_1D' | 'EXPIRED';
  targetDate: string;
  sentAt: string | null;
  status: 'PENDING' | 'SENT' | 'FAILED';
}

// =============================================================================
// EVALUATIONS & SCORECARDS
// =============================================================================

export type EvaluationType = 'AUTOMATED' | 'MANUAL' | 'HYBRID';
export type EvaluationStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type EvaluationCategory =
  | 'DELIVERY'
  | 'QUALITY'
  | 'FULFILLMENT'
  | 'PRICING'
  | 'SERVICE';

export interface EvaluationItemInput {
  criterionName: string;
  category: EvaluationCategory;
  weightPercent: string;
  targetScore?: string;
  actualScore: string;
  commentary?: string | null;
}

export interface CreateEvaluationRequest {
  supplierId: string;
  periodStart: string;
  periodEnd: string;
  evaluationType?: EvaluationType;
  notes?: string | null;
  items: EvaluationItemInput[];
}

export interface CalculateScorecardRequest {
  supplierId: string;
  periodStart: string;
  periodEnd: string;
}

export interface ApproveEvaluationRequest {
  evaluationId: string;
  decision: 'APPROVED' | 'REJECTED';
  comments?: string;
}

export interface EvaluationItemDTO {
  id: string;
  criterionName: string;
  category: EvaluationCategory;
  weightPercent: number;
  targetScore: number;
  actualScore: number;
  weightedScore: number;
  commentary: string | null;
}

export interface SupplierEvaluationDTO {
  id: string;
  supplierId: string;
  supplierName: string;
  periodStart: string;
  periodEnd: string;
  evaluationType: EvaluationType;
  overallScore: number;
  grade: string;
  status: EvaluationStatus;
  evaluatorEmployeeName: string | null;
  approvedByEmployeeName: string | null;
  completedAt: string | null;
  notes: string | null;
  items: EvaluationItemDTO[];
  createdAt: string;
}

export interface AutomatedScorecardResultDTO {
  supplierId: string;
  periodStart: string;
  periodEnd: string;
  totalOrders: number;
  totalReceipts: number;
  onTimeDeliveryRate: number;      // 30% weight
  qualityAcceptanceRate: number;   // 30% weight
  orderFulfillmentRate: number;    // 20% weight
  priceCompetitivenessRate: number;// 10% weight
  leadTimePerformanceRate: number; // 10% weight
  compositeScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  isInsufficientHistory: boolean;
  minOrdersThreshold: number;
}

// =============================================================================
// REPORTS & ANALYTICS
// =============================================================================

export interface SupplierReportFilter {
  companyId?: string;
  branchId?: string;
  categoryId?: string;
  startDate?: string;
  endDate?: string;
  minScore?: number;
  status?: string;
  complianceStatus?: string;
}

export interface SupplierSpendSummaryDTO {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  categoryName: string | null;
  totalPurchaseOrders: number;
  totalSpendAmount: string;
  averageOrderValue: string;
  currencyCode: string;
  spendSharePercent: number;
}

export interface SupplierComplianceMatrixRowDTO {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  complianceStatus: string;
  commercialRegistrationStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'MISSING';
  commercialRegistrationExpiry: string | null;
  taxCardStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'MISSING';
  taxCardExpiry: string | null;
  qualityCertificateStatus: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'NOT_APPLICABLE';
  qualityCertificateExpiry: string | null;
  isCompliant: boolean;
  daysToEarliestExpiration: number | null;
}

export interface SupplierPerformanceLeaderboardItemDTO {
  rank: number;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  categoryName: string | null;
  overallScore: number;
  grade: string;
  onTimeDeliveryRate: number;
  qualityAcceptanceRate: number;
  orderFulfillmentRate: number;
  totalOrdersDelivered: number;
}

export interface SupplierListSummaryDTO {
  total: number;
  active: number;
  pendingApproval: number;
  suspendedOrBlocked: number;
  nonCompliant: number;
}

export interface SupplierAnalyticsDashboardDTO {
  totalSuppliersCount: number;
  activeSuppliersCount: number;
  pendingApprovalCount: number;
  nonCompliantCount: number;
  expiringDocuments30dCount: number;
  totalYtdSpendAmount: string;
  averageEvaluationScore: number;
  topSuppliers: SupplierPerformanceLeaderboardItemDTO[];
  spendByCategory: { categoryName: string; spendAmount: string; percent: number }[];
}

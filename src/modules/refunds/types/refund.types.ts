/**
 * Strict TypeScript Domain Types & DTOs for Refund Management Module
 * Feature: 017-refund-management
 */

export type RefundType =
  | 'FULL_REFUND'
  | 'PARTIAL_REFUND'
  | 'QUANTITY_REFUND'
  | 'EXCHANGE'
  | 'REFUND_WITHOUT_RETURN'
  | 'DEFECTIVE_RETURN'
  | 'ORDER_CANCELLATION';

export type RefundSource =
  | 'POS'
  | 'MANAGEMENT'
  | 'ONLINE_CHANNEL'
  | 'CUSTOMER_SERVICE'
  | 'OTHER_SUPPORTED_CHANNEL';

export type RefundStatus =
  | 'DRAFT'
  | 'REQUESTED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'RECEIVED'
  | 'INSPECTION_PENDING'
  | 'INSPECTED'
  | 'PROCESSING'
  | 'PARTIALLY_COMPLETED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'CLOSED';

export type RefundPaymentStatus =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'PROCESSING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'FAILED'
  | 'CANCELLED';

export type RefundInventoryStatus =
  | 'NOT_RECEIVED'
  | 'RECEIVED'
  | 'INSPECTION_PENDING'
  | 'DISPOSITION_PENDING'
  | 'PARTIALLY_PROCESSED'
  | 'PROCESSED';

export type RefundApprovalDecision = 'PENDING' | 'APPROVED' | 'REJECTED';

export type RefundInspectionStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'PASSED'
  | 'FAILED'
  | 'PARTIAL';

export type RefundDispositionType =
  | 'RESTOCK'
  | 'QUARANTINE'
  | 'DAMAGED'
  | 'SCRAP'
  | 'RETURN_TO_SUPPLIER'
  | 'HOLD';

export type RefundAttachmentType =
  | 'RECEIPT'
  | 'PRODUCT_PHOTO'
  | 'DAMAGE_PROOF'
  | 'APPROVAL_DOC'
  | 'OTHER';

export type ReturnProductCondition =
  | 'GOOD'
  | 'DAMAGED'
  | 'DEFECTIVE'
  | 'QUARANTINE'
  | 'EXPIRED'
  | 'MISSING_PARTS';

export type RefundPaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'MOBILE_WALLET'
  | 'STORE_CREDIT'
  | 'GIFT_CARD'
  | 'OTHER';

export type PromotionClawbackMode =
  | 'PROPORTIONAL_ALLOCATION'
  | 'FULL_CLAWBACK'
  | 'NO_CLAWBACK';

export interface RefundReasonDTO {
  id: string;
  companyId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  requiresApproval: boolean;
  requiresPhysicalReturn: boolean;
  requiresInspection: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface RefundPolicyRuleDTO {
  id: string;
  policyId: string;
  companyId: string;
  branchId: string | null;
  salesChannelId: string | null;
  productCategoryId: string | null;
  refundType: RefundType | null;
  maxReturnDays: number;
  maxAmountWithoutApproval: string;
  approvalLevelsRequired: number;
  allowSelfApproval: boolean;
  allowRefundWithoutInvoice: boolean;
  allowRefundWithoutReturn: boolean;
  requireReturnInspection: boolean;
  allowSplitRefundPayments: boolean;
  allowedPaymentMethods: RefundPaymentMethod[];
  promotionClawbackMode: PromotionClawbackMode;
  priority: number;
  isActive: boolean;
}

export interface RefundPolicyDTO {
  id: string;
  companyId: string;
  policyCode: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  isDefault: boolean;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdBy: string;
  rules: RefundPolicyRuleDTO[];
}

export interface RefundPolicyEvaluation {
  matchedPolicyId: string | null;
  matchedRuleId: string | null;
  maxReturnDays: number;
  isWithinReturnPeriod: boolean;
  daysSinceSale: number;
  requiresApproval: boolean;
  approvalLevelsRequired: number;
  maxAmountWithoutApproval: string;
  allowSelfApproval: boolean;
  allowRefundWithoutInvoice: boolean;
  allowRefundWithoutReturn: boolean;
  requireReturnInspection: boolean;
  allowSplitRefundPayments: boolean;
  allowedPaymentMethods: RefundPaymentMethod[];
  promotionClawbackMode: PromotionClawbackMode;
  reasonsRequiringApproval: string[];
  policyWarnings: string[];
}

export interface EligibleInvoiceLineDTO {
  salesItemId: string;
  productId: string;
  variantId: string;
  inventoryItemId: string;
  unitId: string;
  productName: string;
  sku: string;
  soldQuantity: string;
  returnedQuantity: string;
  remainingRefundableQuantity: string;
  unitPrice: string;
  discountAmount: string;
  taxAmount: string;
  lineTotal: string;
  isGiftLine: boolean;
}

export interface EligibleInvoiceDTO {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  status: string;
  branchId: string;
  storeId: string | null;
  warehouseId: string;
  customerId: string | null;
  customerName: string | null;
  currencyId: number;
  currencyCode: string;
  exchangeRate: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;
  alreadyRefundedTotal: string;
  withinReturnWindow: boolean;
  daysSinceInvoice: number;
  maxReturnDays: number;
  lines: EligibleInvoiceLineDTO[];
}

export interface RefundItemDTO {
  id: string;
  refundId: string;
  salesItemId: string | null;
  salesOrderLineId: string | null;
  productId: string;
  productName: string | null;
  sku: string | null;
  variantId: string | null;
  variantName?: string | null;
  inventoryItemId: string;
  unitId: string;
  unitName?: string | null;
  quantity: string;
  receivedQuantity: string;
  disposedQuantity: string;
  unitPrice: string;
  discountAmount: string;
  promotionClawbackAmount: string;
  taxAmount: string;
  refundAmount: string;
  reasonId: string | null;
  reasonNameEn?: string | null;
  reasonNameAr?: string | null;
  condition: ReturnProductCondition;
  batchId: string | null;
  serialNumbers: string[] | null;
  notes: string | null;
  createdAt?: string;
}

export interface RefundApprovalDTO {
  id: string;
  refundId: string;
  approvalLevel: number;
  policyRuleId: string | null;
  requestedBy: string;
  requestedByName?: string | null;
  assignedApproverId: string | null;
  assignedApproverName?: string | null;
  approvedBy: string | null;
  approvedByName?: string | null;
  decision: RefundApprovalDecision;
  comments: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface AssignedRefundApproverInput {
  approvalLevel: number;
  approverEmployeeId: string;
}

export interface EligibleRefundApproverDTO {
  employeeId: string;
  employeeNumber: string;
  fullName: string;
  email: string;
  jobTitle: string | null;
  roleKeys: string[];
  roleNames: string[];
  maxRefundAmountLimit: number | null;
  eligibleForLevels: number[];
}

export interface RefundPreviewViolationDTO {
  code: string;
  message: string;
  canOverride: boolean;
}

export interface RefundPreviewEvaluationDTO {
  calculation: {
    subtotal: string;
    discountAmount: string;
    promotionClawbackAmount: string;
    taxAmount: string;
    totalAmount: string;
  };
  policy: {
    policyRuleId: string | null;
    requiresApproval: boolean;
    approvalLevelsRequired: number;
    requiresPhysicalReturn: boolean;
    requiresInspection: boolean;
    withinReturnWindow: boolean;
    daysSinceInvoice: number | null;
    maxReturnDays: number;
    maxAmountWithoutApproval: string;
    reasonsRequiringApproval: string[];
    violations: RefundPreviewViolationDTO[];
  };
  reason: RefundReasonDTO | null;
}

export interface EligibleInvoiceSummaryDTO {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string | null;
  branchId: string;
  branchName: string | null;
  grandTotal: string;
  currencyCode: string;
  remainingItemCount: number;
}

export interface RefundFormOptionsDTO {
  branches: Array<{
    id: string;
    code: string;
    name: string;
  }>;
  inventoryItems: Array<{
    inventoryItemId: string;
    productId: string;
    variantId: string | null;
    productName: string;
    sku: string;
    defaultUnitId: string;
    defaultUnitName: string;
    defaultPrice: string;
  }>;
}

export interface RefundInspectionDTO {
  id: string;
  refundId?: string;
  refundItemId: string;
  warehouseId: string;
  warehouseName?: string | null;
  inspectedBy: string;
  inspectedByName?: string | null;
  inspectionStatus: RefundInspectionStatus;
  productCondition: ReturnProductCondition;
  inspectedQuantity: string;
  verifiedSerialNumbers?: string[] | null;
  verifiedBatchId?: string | null;
  inspectionNotes: string | null;
  inspectedAt: string;
}

export interface RefundItemDispositionDTO {
  id: string;
  refundId?: string;
  refundItemId: string;
  warehouseId: string;
  warehouseName?: string | null;
  warehouseLocationId: string | null;
  locationCode?: string | null;
  dispositionType: RefundDispositionType;
  quantity: string;
  batchId?: string | null;
  serialNumbers?: string[] | null;
  inventoryMovementId: string | null;
  purchaseReturnId: string | null;
  processedBy?: string;
  processedByName?: string | null;
  processedAt: string;
  notes?: string | null;
}

export interface RefundPaymentAttemptDTO {
  id: string;
  refundPaymentId?: string;
  attemptNumber: number;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED';
  providerName: string;
  providerReference: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  // biome-ignore lint/suspicious/noExplicitAny: Arbitrary provider JSON metadata compatible with RPC serialization
  requestMetadata?: Record<string, any> | null;
  // biome-ignore lint/suspicious/noExplicitAny: Arbitrary provider JSON metadata compatible with RPC serialization
  responseMetadata?: Record<string, any> | null;
  attemptedBy?: string | null;
  attemptedByName?: string | null;
  attemptedAt: string;
}

export interface RefundPaymentDTO {
  id: string;
  companyId?: string;
  refundId: string;
  originalPaymentId: string | null;
  paymentTransactionId: string | null;
  refundTransactionId: string | null;
  cashMovementId: string | null;
  paymentMethodId?: string | null;
  paymentMethod: RefundPaymentMethod;
  amount: string;
  currencyId: number;
  currencyCode?: string;
  status: RefundPaymentStatus;
  externalReference: string | null;
  idempotencyKey: string;
  isReconciled: boolean;
  reconciledBy?: string | null;
  reconciledAt?: string | null;
  processedBy?: string;
  processedByName?: string | null;
  processedAt: string | null;
  createdAt: string;
  attempts: RefundPaymentAttemptDTO[];
}

export interface RefundAttachmentDTO {
  id: string;
  companyId: string;
  refundId: string;
  refundItemId: string | null;
  attachmentType: RefundAttachmentType;
  fileName: string;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface RefundStatusHistoryDTO {
  id: string;
  refundId?: string;
  previousStatus: RefundStatus | null;
  newStatus: RefundStatus;
  changedBy: string;
  changedByName: string | null;
  changeReason: string | null;
  // biome-ignore lint/suspicious/noExplicitAny: Arbitrary audit metadata JSON compatible with RPC serialization
  metadata: Record<string, any> | null;
  createdAt: string;
}

export interface RefundRequestDTO {
  id: string;
  companyId: string;
  refundNumber: string;
  salesInvoiceId: string | null;
  invoiceNumber: string | null;
  salesInvoiceNumber?: string | null;
  salesOrderId: string | null;
  orderNumber: string | null;
  customerId: string | null;
  customerName: string | null;
  branchId: string;
  branchName: string | null;
  storeId: string | null;
  storeName: string | null;
  posTerminalId: string | null;
  cashSessionId: string | null;
  registerSessionId: string | null;
  salesChannelId: string | null;
  salesReturnId: string | null;
  exchangeId: string | null;
  replacementInvoiceId: string | null;
  replacementInvoiceNumber: string | null;
  refundSource: RefundSource;
  refundType: RefundType;
  status: RefundStatus;
  paymentStatus: RefundPaymentStatus;
  inventoryStatus: RefundInventoryStatus;
  requiresPhysicalReturn: boolean;
  requiresInspection: boolean;
  isWithoutInvoice: boolean;
  policyOverrideApplied: boolean;
  policyOverrideReason: string | null;
  currencyId: number;
  currencyCode?: string;
  exchangeRate: string;
  subtotal: string;
  discountAmount: string;
  promotionClawbackAmount: string;
  taxAmount: string;
  totalAmount: string;
  approvedAmount: string;
  refundedAmount: string;
  reasonId: string | null;
  reasonCode: string | null;
  reasonNameEn: string | null;
  reasonNameAr: string | null;
  notes: string | null;
  idempotencyKey?: string | null;
  createdBy: string;
  createdByName: string | null;
  submittedAt: string | null;
  approvedBy: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isIdempotentReplay?: boolean;
  items: RefundItemDTO[];
  approvals?: RefundApprovalDTO[];
  inspections?: RefundInspectionDTO[];
  dispositions?: RefundItemDispositionDTO[];
  payments?: RefundPaymentDTO[];
  attachments?: RefundAttachmentDTO[];
  statusHistory?: RefundStatusHistoryDTO[];
}

export interface PaginatedRefundsResponse {
  items: RefundRequestDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type RefundReportType =
  | 'SUMMARY'
  | 'BY_DATE'
  | 'BY_BRANCH'
  | 'BY_TERMINAL'
  | 'BY_EMPLOYEE'
  | 'BY_CHANNEL'
  | 'BY_PAYMENT_METHOD'
  | 'BY_REASON'
  | 'REFUND_RATE'
  | 'BY_PRODUCT_VARIANT'
  | 'DAMAGED_DEFECTIVE'
  | 'PENDING_RETURNS'
  | 'PENDING_APPROVALS'
  | 'FAILED_PAYMENTS'
  | 'WITHOUT_PHYSICAL_RETURN'
  | 'BY_INVOICE';

export interface RefundDashboardKPIs {
  totalRefundsToday: string;
  totalRefundsThisMonth: string;
  refundCount: number;
  pendingApprovalCount: number;
  pendingInspectionCount: number;
  failedPaymentCount: number;
  completedRefundsAmount: string;
  refundRatePercent: string;
  grossSalesAmount: string;
  byStatus: Array<{ status: string; count: number; totalAmount: string }>;
  byMethod: Array<{ paymentMethod: string; count: number; totalAmount: string }>;
  byReason: Array<{ reasonCode: string; nameEn: string; nameAr: string; count: number; totalAmount: string }>;
  byBranch: Array<{ branchId: string; branchName: string; count: number; totalAmount: string }>;
}

export interface RefundReportResult {
  reportType: RefundReportType;
  generatedAt: string;
  kpis: RefundDashboardKPIs;
  // biome-ignore lint/suspicious/noExplicitAny: Dynamic report row payload compatible with RPC serialization
  rows: Array<Record<string, any>>;
}

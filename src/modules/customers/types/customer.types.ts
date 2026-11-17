export type CustomerType = 'INDIVIDUAL' | 'BUSINESS';
export type CustomerStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED' | 'MERGED';
export type CustomerApprovalStatus = 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type CustomerSource = 'MANUAL' | 'POS' | 'ONLINE' | 'PHONE' | 'IMPORT' | 'API';
export type DuplicateCheckPolicy = 'DISABLED' | 'WARNING' | 'BLOCK';
export type CustomerStatusAction = 'ACTIVATE' | 'DEACTIVATE' | 'BLOCK' | 'UNBLOCK' | 'ARCHIVE';
export type CustomerAddressTypeCode = 'BILLING' | 'SHIPPING' | 'HOME' | 'WORK' | 'BRANCH' | 'OTHER';
export type DefaultAddressType = 'BILLING' | 'SHIPPING' | 'BOTH';

export interface CustomerIndividualDetailsDto {
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  nationalId: string | null;
}

export interface CustomerBusinessDetailsDto {
  legalName: string;
  tradeName: string | null;
  commercialRegistrationNumber: string | null;
  businessType: string | null;
  website: string | null;
}

export interface CustomerGroupDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  description: string | null;
  defaultPriceListId: string | null;
  defaultPriceListName?: string | null;
  discountPercent: string;
  allowCreditSales: boolean;
  defaultCreditLimit: string;
  priority: number;
  isActive: boolean;
  customerCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerTagDto {
  id: string;
  companyId: string;
  tagCode: string;
  name: string;
  color: string | null;
  isActive: boolean;
  customerCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddressDto {
  id: string;
  companyId: string;
  customerId: string;
  addressId: string;
  addressTypeId: number;
  addressTypeCode: string;
  addressTypeName: string;
  label: string | null;
  countryId: number;
  countryName?: string | null;
  regionId: string | null;
  regionName?: string | null;
  cityName: string | null;
  district: string | null;
  street: string | null;
  buildingNumber: string | null;
  floorNumber: string | null;
  apartmentNumber: string | null;
  postalCode: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  recipientName: string | null;
  recipientPhone: string | null;
  deliveryInstructions: string | null;
  isDefaultBilling: boolean;
  isDefaultShipping: boolean;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerContactDto {
  id: string;
  companyId: string;
  customerId: string;
  contactName: string;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerCreditExposureDto {
  customerId: string;
  allowCreditSales: boolean;
  creditLimit: string;
  currencyId: number;
  currencyCode: string;
  paymentTerms: string | null;
  paymentTermsDays: number;
  gracePeriodDays: number;
  maxOverdueDaysAllowed: number;
  outstandingBalance: string;
  committedOrdersTotal: string;
  totalExposure: string;
  availableCredit: string;
  overdueBalance: string;
  overdueInvoicesCount: number;
  maxOverdueDays: number;
  isCreditHold: boolean;
  creditHoldReason: string | null;
  holdPlacedAt: string | null;
  approvalStatus: CustomerApprovalStatus;
  pendingCreditLimit: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  notes: string | null;
}

export interface CustomerCreditLimitHistoryDto {
  id: string;
  companyId: string;
  customerId: string;
  creditProfileId: string;
  action: string;
  previousLimit: string;
  newLimit: string;
  requestedByEmployeeId: string | null;
  requestedByEmployeeName?: string | null;
  approvedByEmployeeId: string | null;
  approvedByEmployeeName?: string | null;
  reason: string | null;
  createdAt: string;
}

export interface CustomerNoteDto {
  id: string;
  companyId: string;
  customerId: string;
  title: string | null;
  content: string;
  isPinned: boolean;
  createdByEmployeeId: string;
  createdByEmployeeName?: string | null;
  updatedByEmployeeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDocumentDto {
  id: string;
  companyId: string;
  customerId: string;
  documentType: string;
  documentNumber: string | null;
  storageBucket: string;
  fileKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  expiresAt: string | null;
  notes: string | null;
  uploadedByEmployeeId: string;
  uploadedByEmployeeName?: string | null;
  createdAt: string;
}

export interface CustomerDto {
  id: string;
  companyId: string;
  customerCode: string;
  customerType: CustomerType;
  displayName: string;
  customerGroupId: string | null;
  customerGroupName: string | null;
  discountPercent: string;
  phone: string | null;
  normalizedPhone: string | null;
  email: string | null;
  normalizedEmail: string | null;
  taxNumber: string | null;
  paymentTerms: string | null;
  creditLimit: string;
  allowCreditSales: boolean;
  isCreditHold: boolean;
  source: CustomerSource;
  status: CustomerStatus;
  approvalStatus: CustomerApprovalStatus;
  approvedByEmployeeId: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  mergedIntoCustomerId: string | null;
  isWalkin: boolean;
  isActive: boolean;
  notes: string | null;
  availableStoreCredit: string;
  individualDetails: CustomerIndividualDetailsDto | null;
  businessDetails: CustomerBusinessDetailsDto | null;
  tags: CustomerTagDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PosCustomerSummaryDto {
  id: string;
  customerCode: string;
  displayName: string;
  customerType: CustomerType;
  phone: string | null;
  email: string | null;
  customerGroupId: string | null;
  customerGroupName: string | null;
  discountPercent: string;
  status: CustomerStatus;
  approvalStatus: CustomerApprovalStatus;
  isWalkin: boolean;
  allowCreditSales: boolean;
  isCreditHold: boolean;
  availableCredit: string;
  availableStoreCredit: string;
}

export interface DuplicateMatchItem {
  customerId: string;
  customerCode: string;
  displayName: string;
  customerType: CustomerType;
  status: CustomerStatus;
  matchedFields: Array<'phone' | 'email' | 'taxNumber' | 'commercialRegistrationNumber'>;
  policy: DuplicateCheckPolicy;
}

export interface DuplicateCheckResult {
  hasMatches: boolean;
  blockingFields: string[];
  warningFields: string[];
  matches: DuplicateMatchItem[];
}

export interface CustomerSettingDto {
  id: string;
  companyId: string;
  approvalRequired: boolean;
  phoneRequired: boolean;
  emailRequired: boolean;
  groupRequired: boolean;
  duplicatePhoneCheck: DuplicateCheckPolicy;
  duplicateEmailCheck: DuplicateCheckPolicy;
  duplicateTaxNumberCheck: DuplicateCheckPolicy;
  allowDuplicateOverride: boolean;
  autoCodeEnabled: boolean;
  creditEnabled: boolean;
  creditApprovalRequired: boolean;
  addressRequiredForDelivery: boolean;
  defaultGroupId: string | null;
  walkinCustomerId: string | null;
  updatedAt: string;
}

export interface CustomerTimelineEventDto {
  id: string;
  category:
    | 'ORDER'
    | 'INVOICE'
    | 'PAYMENT'
    | 'RETURN'
    | 'REFUND'
    | 'DELIVERY'
    | 'PROMOTION'
    | 'GROUP'
    | 'CREDIT'
    | 'NOTE'
    | 'AUDIT';
  title: string;
  description: string;
  referenceId: string | null;
  referenceNumber: string | null;
  amount: string | null;
  status: string | null;
  actorName: string | null;
  occurredAt: string;
  metadata?: Record<string, string | number | boolean | null> | null;
}

export interface CustomerMergeResultDto {
  mergeHistoryId: string;
  sourceCustomerId: string;
  masterCustomerId: string;
  mergedAt: string;
  relinkedCounts: Record<string, number>;
}

export interface CustomerImportRowResult {
  rowNumber: number;
  status: 'CREATED' | 'SKIPPED' | 'ERROR';
  customerCode?: string;
  displayName?: string;
  error?: string;
}

export interface CustomerImportResultDto {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  rows: CustomerImportRowResult[];
}

export interface CustomerReportsSummaryDto {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  blockedCustomers: number;
  mergedCustomers: number;
  pendingApprovals: number;
  individualCount: number;
  businessCount: number;
  creditEnabledCount: number;
  creditHoldCount: number;
  byGroup: Array<{
    groupId: string | null;
    groupName: string;
    customerCount: number;
  }>;
  bySource: Array<{
    source: string;
    customerCount: number;
  }>;
  recentSignups: Array<{
    date: string;
    count: number;
  }>;
  creditOverview: {
    totalCreditLimit: string;
    totalOutstanding: string;
    totalOverdue: string;
  };
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

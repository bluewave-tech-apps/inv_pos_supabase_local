/**
 * Domain types, enums, and DTO contracts for Sales Channels Management.
 * Feature: 015-sales-channels-management
 */

export type SalesChannelStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'ARCHIVED'

export type SalesChannelReservationPolicy =
  | 'RESERVE_ON_CHECKOUT'
  | 'RESERVE_ON_CONFIRMATION'
  | 'MANUAL_RESERVATION'
  | 'NONE'

export type SalesChannelShipmentTriggerStage =
  | 'MANUAL'
  | 'ON_ORDER_CONFIRMATION'
  | 'ON_PAYMENT_CAPTURED'
  | 'ON_PACKING_COMPLETED'
  | 'ON_INVOICE_POSTED'

export type SalesChannelListingStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'SUSPENDED'

export type SalesChannelInventoryPolicyType = 'SHARED' | 'ALLOCATED' | 'PRIORITY_BASED'

export type IntegrationConnectionStatus =
  | 'DISCONNECTED'
  | 'CONNECTED'
  | 'ERROR'
  | 'EXPIRED'
  | 'DISABLED'

export type IntegrationSyncStatus =
  | 'IDLE'
  | 'RUNNING'
  | 'SUCCESS'
  | 'PARTIAL_FAILURE'
  | 'FAILED'

export type SyncJobType =
  | 'CATALOG_PUSH'
  | 'PRICE_PUSH'
  | 'INVENTORY_PUSH'
  | 'ORDER_IMPORT'
  | 'WEBHOOK_ORDER'
  | 'CONNECTION_TEST'

export type SyncLogStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'PARTIAL_FAILURE' | 'FAILED'

export type MappingEntityType = 'PRODUCT' | 'VARIANT' | 'ORDER'

export type SalesChannelApprovalOperationType =
  | 'ACTIVATE_CHANNEL'
  | 'SUSPEND_CHANNEL'
  | 'BULK_PUBLISH_LISTINGS'
  | 'ALLOCATION_OVERRIDE'

export type SalesChannelApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED'

export type PromotionChannelMap =
  | 'POS'
  | 'ONLINE_STORE'
  | 'MOBILE_APP'
  | 'DIRECT_SALES'
  | 'B2B_WHOLESALE'
  | 'ALL'

export interface SalesChannelActorContext {
  companyId: bigint
  employeeId: bigint
  userId: string | null
  ipAddress?: string | null
  userAgent?: string | null
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface SalesChannelTypeDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr: string | null
  description: string | null
  isSystem: boolean
  defaultIsInternal: boolean
  promotionChannelMap: PromotionChannelMap | null
  createdAt: string
  updatedAt: string
}

export interface SalesChannelSettingsDto {
  id: string
  salesChannelId: string
  allowGuestCheckout: boolean
  requireCustomer: boolean
  allowDiscount: boolean
  allowReturns: boolean
  allowBackorders: boolean
  minimumOrderAmount: string | null
  maximumOrderAmount: string | null
  createdAt: string
  updatedAt: string
}

export interface SalesChannelOrderSettingsDto {
  id: string
  salesChannelId: string
  requirePaymentBeforeConfirmation: boolean
  reservationPolicy: SalesChannelReservationPolicy
  reservationExpiryMinutes: number
  allowPartialFulfillment: boolean
  allowOrderCancellation: boolean
  autoConfirmOrders: boolean
  shipmentTriggerStage: SalesChannelShipmentTriggerStage
  createdAt: string
  updatedAt: string
}

export interface SalesChannelInventoryPolicyDto {
  id: string
  salesChannelId: string
  inventoryPolicy: SalesChannelInventoryPolicyType
  safetyStock: string
  bufferQuantity: string
  maxSellableQuantity: string | null
  allowNegativeStock: false
  createdAt: string
  updatedAt: string
}

export interface SalesChannelDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr: string | null
  channelTypeId: string
  channelTypeCode: string
  channelTypeName: string
  description: string | null
  status: SalesChannelStatus
  isInternal: boolean
  defaultCurrencyId: number
  defaultCurrencyCode?: string
  activatedAt: string | null
  deactivatedAt: string | null
  createdByEmployeeId: string | null
  updatedByEmployeeId: string | null
  createdAt: string
  updatedAt: string
}

export interface SalesChannelDetailDto extends SalesChannelDto {
  channelType: SalesChannelTypeDto
  settings: SalesChannelSettingsDto | null
  orderSettings: SalesChannelOrderSettingsDto | null
  inventoryPolicy: SalesChannelInventoryPolicyDto | null
  counts?: {
    listings: number
    publishedListings: number
    fulfillmentLocations: number
    priceLists: number
    paymentMethods: number
    integrations: number
    pendingApprovals: number
  }
}

export interface SalesChannelListingDto {
  id: string
  companyId: string
  salesChannelId: string
  productId: string
  productVariantId: string | null
  productCode?: string
  productName?: string
  productStatus?: string
  variantSku?: string | null
  variantName?: string | null
  externalProductId: string | null
  externalSku: string | null
  displayName: string | null
  descriptionOverride: string | null
  listingStatus: SalesChannelListingStatus
  publishedAt: string | null
  unpublishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface BulkListingResultItemDto {
  productId: string
  productVariantId: string | null
  listingId: string | null
  success: boolean
  errorCode: string | null
  message: string | null
}

export interface BulkListingResultDto {
  totalRequested: number
  succeededCount: number
  failedCount: number
  pendingApprovalRequestId?: string | null
  results: BulkListingResultItemDto[]
}

export interface CompanyActivePriceListDto {
  id: string
  code: string
  name: string
  type: string
  status: string
  currencyId: number | null
  currencyCode: string | null
  hasPublishedVersion: boolean
  publishedVersionNumber: number | null
}

export interface SalesChannelPriceListAssignmentDto {
  id: string
  companyId: string
  salesChannelId: string
  priceListId: string
  priceListCode: string
  priceListName: string
  priceListStatus: string
  hasPublishedVersion: boolean
  publishedVersionNumber: number | null
  currencyId: number | null
  currencyCode: string | null
  priority: number
  isDefault: boolean
  effectiveFrom: string | null
  effectiveTo: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface SalesChannelFulfillmentLocationDto {
  id: string
  companyId: string
  salesChannelId: string
  branchId: string
  branchCode: string
  branchName: string
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  warehouseIsCentral: boolean
  priority: number
  isDefault: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface SalesChannelInventoryAllocationDto {
  id: string
  companyId: string
  salesChannelId: string
  warehouseId: string
  warehouseCode?: string
  warehouseName?: string
  productVariantId: string
  variantSku?: string
  variantName?: string
  allocatedQuantity: string
  priority: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface ChannelWarehouseAvailabilityDto {
  warehouseId: string
  warehouseCode: string
  priority: number
  onHand: string
  reserved: string
  sellable: string
}

export interface ChannelAvailabilityItemDto {
  productVariantId: string
  inventoryTracked: boolean
  centralOnHand: string
  centralReserved: string
  channelAllocatedCap: string | null
  effectiveSafetyAndBuffer: string
  sellableQuantity: string
  warehouseBreakdown: ChannelWarehouseAvailabilityDto[]
}

export interface PaymentMethodCatalogDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr: string | null
  legacyEnumValue: string
  isSystem: boolean
  isActive: boolean
  requiresReference: boolean
  supportsRefund: boolean
  createdAt: string
  updatedAt: string
}

export interface SalesChannelPaymentMethodDto {
  id: string
  companyId: string
  salesChannelId: string
  paymentMethodId: string
  paymentMethodCode: string
  paymentMethodName: string
  paymentMethodNameAr: string | null
  legacyEnumValue: string
  requiresReference: boolean
  supportsRefund: boolean
  isActive: boolean
  priority: number
  createdAt: string
  updatedAt: string
}

// Plain JSON object alias compatible with TanStack Start RPC Serializer
// biome-ignore lint/suspicious/noExplicitAny: Plain JSON object alias required by TanStack Start RPC serializer
export type SalesChannelJsonObject = Record<string, any>

export interface MaskedIntegrationDto {
  id: string
  salesChannelId: string
  provider: string
  externalAccountId: string
  externalStoreId: string | null
  connectionStatus: IntegrationConnectionStatus
  lastSyncAt: string | null
  lastSyncStatus: IntegrationSyncStatus
  syncSettings?: SalesChannelJsonObject
  hasCredentials: boolean
  keyHint: string | null
  encryptionKeyVersion: number
  createdAt?: string
  updatedAt?: string
}

export interface SalesChannelIntegrationLogDto {
  id: string
  companyId: string
  salesChannelId: string
  integrationId: string
  jobType: SyncJobType
  status: SyncLogStatus
  itemsProcessed: number
  itemsSucceeded: number
  itemsFailed: number
  errorSummary: string | null
  startedAt: string
  completedAt: string | null
  triggeredByEmployeeId: string | null
}

export interface SalesChannelExternalMappingDto {
  id: string
  companyId: string
  salesChannelId: string
  entityType: MappingEntityType
  internalEntityId: string
  externalEntityId: string
  externalReference: string | null
  lastSyncedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SalesChannelApprovalRequestDto {
  id: string
  companyId: string
  salesChannelId: string
  salesChannelCode?: string
  salesChannelName?: string
  approvalPolicyId: string | null
  operationType: SalesChannelApprovalOperationType
  referenceEntityType: string
  referenceEntityId: string
  branchId: string | null
  warehouseId: string | null
  requestedByEmployeeId: string
  requestedByName?: string | null
  approvedByEmployeeId: string | null
  approvedByName?: string | null
  status: SalesChannelApprovalStatus
  reason: string
  decisionNotes: string | null
  requestedPayload: SalesChannelJsonObject
  requestedAt: string
  decidedAt: string | null
  expiresAt: string | null
  appliedAt?: string | null
}

export interface SalesChannelAuditLogDto {
  id: string
  companyId: string
  salesChannelId: string | null
  branchId?: string | null
  warehouseId?: string | null
  entityType: string
  entityId: string
  action: string
  actorEmployeeId: string | null
  actorName?: string | null
  beforeState: SalesChannelJsonObject | null
  afterState: SalesChannelJsonObject | null
  metadata?: SalesChannelJsonObject | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

export interface CustomerAddressDto {
  id: string
  companyId: string
  customerId: string
  addressId: string
  addressTypeId: number
  addressTypeName?: string
  label: string | null
  isDefaultShipping: boolean
  isDefaultBilling: boolean
  countryId: number
  regionId: string | null
  cityName: string
  district: string | null
  street: string
  postalCode: string | null
  createdAt: string
  updatedAt: string
}

export interface ChannelSalesReportRowDto {
  groupKey: string
  groupLabel: string
  salesChannelId: string | null
  salesChannelCode: string | null
  branchId: string | null
  warehouseId: string | null
  orderCount: number
  invoiceCount: number
  returnCount: number
  grossSalesAmount: string
  discountAmount: string
  taxAmount: string
  returnAmount: string
  netRevenueAmount: string
}

export interface ChannelSalesReportSummaryDto {
  fromDate: string
  toDate: string
  groupBy: 'CHANNEL' | 'DAY' | 'PRODUCT' | 'BRANCH' | 'WAREHOUSE'
  currencyCode: string | null
  totals: {
    orderCount: number
    invoiceCount: number
    returnCount: number
    grossSalesAmount: string
    discountAmount: string
    taxAmount: string
    returnAmount: string
    netRevenueAmount: string
  }
  rows: ChannelSalesReportRowDto[]
}

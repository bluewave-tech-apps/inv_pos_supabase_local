import type { Decimal } from 'decimal.js'
import type {
  RefundInventoryStatus,
  RefundPaymentStatus,
  RefundRequestDTO,
  RefundStatus,
} from '@/modules/refunds/types/refund.types'

export type PosJsonValue =
  | string
  | number
  | boolean
  | null
  | PosJsonValue[]
  | { [key: string]: PosJsonValue }

export type PosJsonObject = { [key: string]: PosJsonValue }

// ============================================================================
// ENUMS (Strictly aligned with prisma/schema.prisma & data-model.md)
// ============================================================================

export type PosTerminalType = 'COUNTER' | 'MOBILE' | 'TABLET' | 'SELF_SERVICE'

export type PosTerminalStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'MAINTENANCE'
  | 'SUSPENDED'
  | 'DECOMMISSIONED'

export type PosWarehousePolicy =
  | 'DEFAULT_ONLY'
  | 'ALLOW_ALLOWED_LIST'
  | 'REQUIRE_APPROVAL_NON_DEFAULT'

export type PosAvailabilityPolicy =
  | 'BLOCK'
  | 'MANAGER_APPROVAL'
  | 'ALTERNATIVE_WAREHOUSE'
  | 'BACKORDER'
  | 'ALLOW_NEGATIVE'

export type PosReturnWarehousePolicy =
  | 'DEFAULT_WAREHOUSE'
  | 'ORIGINAL_SALE_WAREHOUSE'
  | 'ANY_ALLOWED_WAREHOUSE'
  | 'QUARANTINE_WAREHOUSE'

export type PosDeviceType =
  | 'COUNTER_TERMINAL'
  | 'TABLET'
  | 'MOBILE_HANDHELD'
  | 'SELF_SERVICE_KIOSK'
  | 'BARCODE_SCANNER'
  | 'CARD_READER'
  | 'CUSTOMER_DISPLAY'

export type PosDeviceStatus =
  | 'REGISTERED'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'MAINTENANCE'
  | 'REVOKED'

export type PosRegisterStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'RETIRED'

export type PosRegisterSessionStatus =
  | 'OPEN'
  | 'CLOSING'
  | 'CLOSED'
  | 'PENDING_VARIANCE_APPROVAL'
  | 'RECONCILED'
  | 'FORCE_CLOSED'

export type PosShiftStatus = 'ACTIVE' | 'HANDED_OVER' | 'ENDED' | 'FORCE_ENDED'

export type PosSessionStatus = 'OPEN' | 'CLOSED' | 'RECONCILED' | 'FORCE_CLOSED'

export type CashMovementType =
  | 'OPENING_FLOAT'
  | 'CASH_SALE'
  | 'CASH_REFUND'
  | 'CASH_IN'
  | 'CASH_OUT'
  | 'ADJUSTMENT'

export type PaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'MOBILE_WALLET'
  | 'STORE_CREDIT'
  | 'GIFT_CARD'
  | 'OTHER'

export type PosSettingScope = 'COMPANY' | 'BRANCH' | 'STORE' | 'TERMINAL'

export type PosSettingGroup =
  | 'GENERAL'
  | 'CHECKOUT'
  | 'PAYMENT'
  | 'INVENTORY'
  | 'REGISTER'
  | 'RECEIPT'
  | 'OFFLINE'

export type PosSuspendedCartStatus =
  | 'SUSPENDED'
  | 'RESUMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED'

export type PosApprovalOperationType =
  | 'MANUAL_DISCOUNT'
  | 'PRICE_OVERRIDE'
  | 'MINIMUM_PRICE_EXCEPTION'
  | 'STOCK_OVERRIDE'
  | 'REFUND_OVERRIDE'
  | 'PAYMENT_VOID'
  | 'REGISTER_VARIANCE'
  | 'FORCE_CLOSE_SESSION'
  | 'FORCE_CLOSE_REGISTER'
  | 'OFFLINE_CONFLICT'

export type PosApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED'

export type PosOfflineOperationStatus =
  | 'PENDING'
  | 'SYNCING'
  | 'SYNCED'
  | 'CONFLICT'
  | 'FAILED'
  | 'RESOLVED'
  | 'DISCARDED'

export type PosRoleTemplateKey =
  | 'pos_administrator'
  | 'pos_manager'
  | 'senior_cashier'
  | 'cashier'
  | 'sales_associate'
  | 'stock_controller'
  | 'pos_auditor'

// ============================================================================
// CORE DOMAIN DTOs (BigInt values serialized as strings across API boundaries)
// ============================================================================

export interface PosTerminalWarehouseDto {
  id: string
  companyId: string
  posTerminalId: string
  warehouseId: string
  warehouseName?: string
  warehouseCode?: string | null
  isDefault: boolean
  canSell: boolean
  canReturn: boolean
  priority: number
  isActive: boolean
  assignedByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosTerminalEmployeeDto {
  id: string
  companyId: string
  posTerminalId: string
  employeeId: string
  employeeName?: string
  employeeCode?: string | null
  assignedByEmployeeId?: string | null
  assignedAt: string
  validFrom: string
  validUntil?: string | null
  isPrimary: boolean
  isActive: boolean
  revokedByEmployeeId?: string | null
  revokedAt?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosDeviceDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  posTerminalId?: string | null
  deviceCode: string
  deviceName: string
  deviceType: PosDeviceType
  serialNumber?: string | null
  hardwareFingerprint?: string | null
  ipAddress?: string | null
  appVersion?: string | null
  status: PosDeviceStatus
  lastSeenAt?: string | null
  registeredByEmployeeId?: string | null
  revokedByEmployeeId?: string | null
  revokedAt?: string | null
  revocationReason?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosTerminalPrinterDto {
  id: string
  companyId: string
  posTerminalId: string
  posDeviceId?: string | null
  printerName: string
  connectionType: 'USB' | 'NETWORK' | 'BLUETOOTH' | 'BROWSER'
  ipAddress?: string | null
  port?: number | null
  paperSize: string
  isDefault: boolean
  autoPrintReceipt: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface PosTerminalPaymentMethodDto {
  id: string
  companyId: string
  posTerminalId: string
  paymentMethod: PaymentMethod
  isEnabled: boolean
  requiresReference: boolean
  allowRefund: boolean
  minAmount?: number | null
  maxAmount?: number | null
  gatewayProvider?: string | null
  gatewayConfig?: PosJsonObject | null
  displayOrder: number
  updatedByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosTerminalRegisterLinkDto {
  id: string
  companyId: string
  posTerminalId: string
  cashRegisterId: string
  registerCode?: string
  registerName?: string
  isDefault: boolean
  isActive: boolean
  assignedByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosTerminalPriceListSummaryDto {
  id: string
  code: string
  name: string
  type: string
  status: string
  archivedAt: string | null
  isEffectiveActive: boolean
  isDefault: boolean
  allowManualOverride: boolean
  activeVersionId: string | null
  activeVersionNumber: number | null
  effectiveFrom: string | null
  currencyId: number | null
  currencyCode: string | null
  currencySymbol: string | null
  taxInclusive: boolean
  pricedItemsCount: number
}

export interface PosTerminalDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  storeName?: string
  branchName?: string
  assignedWarehouseId: string
  assignedWarehouseName?: string
  terminalCode: string
  name: string
  terminalType: PosTerminalType
  status: PosTerminalStatus
  salesChannel: string
  salesChannelId?: string | null
  defaultPriceListId?: string | null
  defaultPriceListInfo?: PosTerminalPriceListSummaryDto | null
  defaultCurrencyId?: number | null
  defaultCurrencyCode?: string | null
  defaultCurrencySymbol?: string | null
  receiptTemplateId?: string | null
  receiptTemplateName?: string | null
  receiptHeader?: string | null
  receiptFooter?: string | null
  ipAddress?: string | null
  allowCashSales: boolean
  allowCardSales: boolean
  allowReturns: boolean
  allowDiscounts: boolean
  allowOfflineSales: boolean
  warehouseSelectionPolicy: PosWarehousePolicy
  inventoryAvailabilityPolicy: PosAvailabilityPolicy
  returnWarehousePolicy: PosReturnWarehousePolicy
  alternativeWarehousePolicy: PosWarehousePolicy
  isActive: boolean
  createdByEmployeeId?: string | null
  updatedByEmployeeId?: string | null
  deletedAt?: string | null
  warehouses?: PosTerminalWarehouseDto[]
  employees?: PosTerminalEmployeeDto[]
  devices?: PosDeviceDto[]
  printers?: PosTerminalPrinterDto[]
  paymentMethods?: PosTerminalPaymentMethodDto[]
  registers?: PosTerminalRegisterLinkDto[]
  createdAt: string
  updatedAt: string
}

export interface PosCashRegisterDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  registerCode: string
  name: string
  currencyId?: number | null
  status: PosRegisterStatus
  isActive: boolean
  createdByEmployeeId?: string | null
  activeSession?: PosRegisterSessionDto | null
  createdAt: string
  updatedAt: string
}

export interface PosRegisterSessionDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  cashRegisterId: string
  registerCode?: string
  registerName?: string
  posTerminalId?: string | null
  openedByEmployeeId: string
  openedByName?: string
  closedByEmployeeId?: string | null
  closedByName?: string | null
  reconciledByEmployeeId?: string | null
  forceClosedByEmployeeId?: string | null
  openedAt: string
  closedAt?: string | null
  reconciledAt?: string | null
  status: PosRegisterSessionStatus
  openingBalance: number
  cashSalesTotal: number
  cashRefundsTotal: number
  cashInTotal: number
  cashOutTotal: number
  adjustmentTotal: number
  expectedCash: number
  actualCash?: number | null
  cashVariance?: number | null
  closingNotes?: string | null
  forceCloseReason?: string | null
  varianceApproved?: boolean | null
  createdAt: string
  updatedAt: string
}

export interface PosCashMovementDto {
  id: string
  posSessionId?: string | null
  registerSessionId?: string | null
  movementType: CashMovementType
  amount: number
  paymentTransactionId?: string | null
  reason?: string | null
  authorizedByEmployeeId?: string | null
  performedByEmployeeId?: string | null
  performedByName?: string
  referenceType?: string | null
  referenceId?: string | null
  createdAt: string
}

export interface PosSessionDto {
  id: string
  companyId: string
  terminalId: string
  terminalCode?: string
  terminalName?: string
  deviceId?: string | null
  registerSessionId?: string | null
  cashierEmployeeId: string
  cashierName?: string
  startedByEmployeeId?: string | null
  endedByEmployeeId?: string | null
  forceClosedByEmployeeId?: string | null
  forceCloseReason?: string | null
  status: PosSessionStatus
  openingFloat: number
  expectedCash: number
  actualCash?: number | null
  cashVariance?: number | null
  totalSales: number
  totalReturns: number
  closingNotes?: string | null
  reconciledByEmployeeId?: string | null
  reconciledAt?: string | null
  openedAt: string
  closedAt?: string | null
  lastActivityAt: string
}

export interface PosEmployeeShiftDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  posTerminalId: string
  posSessionId?: string | null
  registerSessionId?: string | null
  employeeId: string
  employeeName?: string
  handedOverFromShiftId?: string | null
  handedOverToEmployeeId?: string | null
  handedOverToName?: string | null
  status: PosShiftStatus
  startedAt: string
  endedAt?: string | null
  salesCount: number
  salesTotal: number
  returnsTotal: number
  notes?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosSettingDto {
  id: string
  companyId: string
  scopeType: PosSettingScope
  branchId?: string | null
  storeId?: string | null
  posTerminalId?: string | null
  settingGroup: PosSettingGroup
  settingKey: string
  settingValue: PosJsonValue
  updatedByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosResolvedSettings {
  GENERAL: PosJsonObject
  CHECKOUT: PosJsonObject
  PAYMENT: PosJsonObject
  INVENTORY: PosJsonObject
  REGISTER: PosJsonObject
  RECEIPT: PosJsonObject
  OFFLINE: PosJsonObject
}

export interface PosSuspendedCartLineDto {
  id: string
  suspendedCartId: string
  inventoryItemId: string
  itemCode?: string
  itemName?: string
  warehouseId: string
  unitOfMeasureId: string
  quantity: number
  manualUnitPrice?: number | null
  manualDiscountAmount: number
  notes?: string | null
}

export interface PosSuspendedCartDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  posTerminalId: string
  posSessionId?: string | null
  customerId?: string | null
  customerName?: string | null
  createdByEmployeeId: string
  createdByName?: string
  resumedByEmployeeId?: string | null
  cartReference: string
  status: PosSuspendedCartStatus
  couponCodes: string[]
  promotionCodes?: string[]
  notes?: string | null
  expiresAt?: string | null
  resumedAt?: string | null
  lines: PosSuspendedCartLineDto[]
  createdAt: string
  updatedAt: string
}

export interface PosActionApprovalDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  posTerminalId: string
  posSessionId?: string | null
  registerSessionId?: string | null
  approvalPolicyId?: string | null
  operationType: PosApprovalOperationType
  referenceEntityType: string
  referenceEntityId: string
  requestedByEmployeeId: string
  requestedByName?: string
  approverEmployeeId?: string | null
  approverName?: string | null
  status: PosApprovalStatus
  requestedAmount?: number | null
  requestedPercent?: number | null
  reason: string
  decisionNotes?: string | null
  metadata?: PosJsonObject | null
  requestedAt: string
  decidedAt?: string | null
  expiresAt?: string | null
}

export interface PosOfflineOperationDto {
  id: string
  companyId: string
  branchId: string
  storeId: string
  posTerminalId: string
  posDeviceId?: string | null
  cashierEmployeeId: string
  localOperationId: string
  idempotencyKey: string
  operationType: 'CHECKOUT' | 'CASH_MOVEMENT'
  offlineCreatedAt: string
  status: PosOfflineOperationStatus
  syncedInvoiceId?: string | null
  conflictType?: string | null
  conflictDetails?: PosJsonObject | null
  payload: PosJsonObject
  errorMessage?: string | null
  resolvedByEmployeeId?: string | null
  resolvedAt?: string | null
  syncedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface PosPinCredentialSummaryDto {
  employeeId: string
  isConfigured: boolean
  pinLength?: number
  failedAttempts: number
  lockedUntil?: string | null
  lastVerifiedAt?: string | null
  pinUpdatedAt?: string | null
}

export interface PosAbacEvaluationResult {
  allowed: boolean
  reason?: string
  requiresApproval: boolean
  approvalOperationType?: PosApprovalOperationType
  effectiveMaxDiscountPercent?: number | null
  effectiveMaxRefundAmount?: number | null
}

export interface PosTerminalHealthSummary {
  totalTerminals: number
  activeTerminals: number
  maintenanceTerminals: number
  suspendedTerminals: number
  openPosSessions: number
  openRegisterSessions: number
  pendingApprovals: number
  offlineConflicts: number
}

export interface PosCurrencyInfo {
  code: string
  symbol?: string | null
  decimalPlaces?: number
}

export interface PosReportHeaderContext {
  companyName: string
  companyLegalName?: string | null
  companyTaxNumber?: string | null
  branchName?: string | null
  currency: PosCurrencyInfo
  generatedAt: string
}

export interface PosDailySalesReportRow {
  date: string
  terminalId: string
  terminalCode: string
  terminalName: string
  invoiceCount: number
  grossSales: number
  discountTotal: number
  taxTotal: number
  netSales: number
  returnsTotal: number
  netRevenue: number
  averageTicket: number
  cashTotal: number
  cardTotal: number
  otherPaymentsTotal: number
  paymentBreakdown?: Record<string, number>
}

export interface PosEmployeePerformanceRow {
  employeeId: string
  employeeName: string
  employeeCode?: string | null
  shiftCount: number
  salesCount: number
  grossSales: number
  averageTicket: number
  discountsGranted: number
  returnsProcessed: number
  returnsTotal: number
  netSales: number
  voidsCount: number
  cashVarianceTotal: number
}

export interface PosProductSalesReportRow {
  inventoryItemId: string
  sku: string
  productName: string
  productNameAr?: string | null
  categoryId: string
  categoryName: string
  categoryNameAr?: string | null
  uom: string
  qtySold: number
  grossAmount: number
  discountAmount: number
  taxAmount: number
  netAmount: number
  estimatedCost: number
  grossMargin: number
  marginPercent: number
  sharePercent: number
}

export interface PosProductCategoryRollup {
  categoryId: string
  categoryName: string
  categoryNameAr?: string | null
  qtySold: number
  netAmount: number
  sharePercent: number
}

export interface PosPaymentMixReportRow {
  paymentMethod: string
  paymentMethodCode?: string | null
  paymentMethodName?: string | null
  paymentMethodNameAr?: string | null
  transactionCount: number
  totalAmount: number
  averageTicket: number
  sharePercent: number
}

export interface PosRegisterXZReportDto {
  reportKind: 'X_REPORT' | 'Z_REPORT'
  registerSessionId: string
  registerCode: string
  registerName: string
  status: PosRegisterSessionStatus
  branchName: string
  branchPhone?: string | null
  branchAddress?: string | null
  storeName: string
  terminalCode?: string | null
  terminalName?: string | null
  companyName: string
  companyTaxNumber?: string | null
  currency: PosCurrencyInfo
  openedByName: string
  closedByName?: string | null
  reconciledByName?: string | null
  forceClosedByName?: string | null
  openedAt: string
  closedAt?: string | null
  reconciledAt?: string | null
  generatedAt: string
  blindCountMasked: boolean
  salesSummary: {
    invoiceCount: number
    voidsCount: number
    grossSales: number
    discountTotal: number
    taxTotal: number
    totalBilled: number
    returnsCount: number
    returnsTotal: number
    netRevenue: number
    averageTicket: number
  }
  tenders: Array<{
    paymentMethod: string
    paymentMethodCode?: string | null
    paymentMethodName?: string | null
    paymentMethodNameAr?: string | null
    count: number
    amount: number
  }>
  drawerReconciliation: {
    openingBalance: number
    cashSalesTotal: number
    cashInTotal: number
    cashOutTotal: number
    cashRefundsTotal: number
    adjustmentTotal: number
    expectedCash: number | null
    actualCash: number | null
    cashVariance: number | null
    varianceApproved: boolean | null
    closingNotes?: string | null
    forceCloseReason?: string | null
  }
  cashMovements: Array<{
    id: string
    movementType: string
    amount: number
    reason?: string | null
    performedByName?: string | null
    createdAt: string
  }>
}

export interface PosEffectivePaymentMethodDto {
  key: string
  salesChannelPaymentMethodId: string | null
  paymentMethodId: string | null
  code: string
  name: string
  nameAr: string | null
  legacyEnumValue: PaymentMethod
  priority: number
  requiresReference: boolean
  minAmount: string | null
  maxAmount: string | null
  allowRefund: boolean
  source: 'SALES_CHANNEL' | 'TERMINAL' | 'DEFAULT'
}

export interface PosEffectivePaymentMethodsResponse {
  terminalId: string
  salesChannelId: string | null
  salesChannelCode: string | null
  salesChannelName: string | null
  salesChannelNameAr: string | null
  channelHasConfiguredMethods: boolean
  methods: PosEffectivePaymentMethodDto[]
}

export interface PosRecentReturnRefundSummaryDTO {
  id: string
  refundNumber: string
  status: RefundStatus
  paymentStatus: RefundPaymentStatus
  inventoryStatus: RefundInventoryStatus
  totalAmount: string
  approvedAmount: string
  refundedAmount: string
  updatedAt: string
}

export interface PosRecentReturnDTO {
  id: string
  returnNumber: string
  originalSalesInvoiceId: string
  originalInvoiceNumber: string
  customerId: string | null
  customerName: string
  returnDate: string
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'POSTED' | 'REJECTED'
  totalRefundAmount: string
  isRefunded: boolean
  createdByEmployeeId: string
  rejectionReason: string | null
  refund: PosRecentReturnRefundSummaryDTO | null
}

export interface PosReturnDetailLineDTO {
  id: string
  salesInvoiceLineId: string
  inventoryItemId: string
  itemName: string
  itemSku: string
  quantity: string
  condition: string
  disposition: string
  targetStockStatus: string
  destinationWarehouseId: string
  destinationWarehouseName: string
  originalUnitPrice: string
  refundTaxAmount: string
  refundLineTotal: string
  reasonNotes: string | null
}

export interface PosReturnDetailDTO {
  id: string
  isIdempotentReplay: boolean
  companyId: string
  branchId: string
  originalSalesInvoiceId: string
  originalInvoiceNumber: string
  customerId: string | null
  customerName: string
  returnNumber: string
  salesChannelId: string | null
  returnDate: string
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'POSTED' | 'REJECTED'
  totalRefundAmount: string
  isRefunded: boolean
  inventoryTransactionId: string | null
  createdByEmployeeId: string
  rejectionReason: string | null
  lines: PosReturnDetailLineDTO[]
  refundRequest: RefundRequestDTO | null
  exchange: {
    id: string
    replacementInvoiceId: string
    replacementInvoiceNumber: string
    returnCreditAmount: string
    replacementTotalAmount: string
    netDifference: string
  } | null
  refundTransactions: Array<{
    id: string
    paymentMethod: string | null
    amount: string
    paymentReference: string | null
  }>
}

export type DecimalLike = Decimal | number | string

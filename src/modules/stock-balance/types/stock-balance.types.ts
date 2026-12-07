/**
 * Stock Balance & Centralized Inventory Stock Engine Domain Types & DTOs
 * Feature: 007-stock-balance-engine
 */

export type StockStatus =
  | 'AVAILABLE'
  | 'QUARANTINED'
  | 'DAMAGED'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'IN_TRANSIT';

export type StockLevelFilter = 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export type InventoryTransactionType =
  | 'OPENING_BALANCE'
  | 'PURCHASE_RECEIPT'
  | 'SALES_ISSUE'
  | 'SALES_RETURN'
  | 'PURCHASE_RETURN'
  | 'STOCK_ADJUSTMENT'
  | 'TRANSFER_DISPATCH'
  | 'TRANSFER_RECEIPT'
  | 'INVENTORY_REVERSAL'
  | 'STOCK_RECONCILIATION'
  | 'STATUS_TRANSFER';

export type MovementCategory =
  | 'ALL'
  | 'RECEIPTS'
  | 'SALES_OUTBOUND'
  | 'TRANSFERS'
  | 'ADJUSTMENTS_COUNTS'
  | 'REVERSALS';

export type TransitViewFilter = 'ALL' | 'PHYSICAL_ONLY' | 'TRANSIT_ONLY';

export interface MovementSourceDocumentDTO {
  entityType:
    | 'PURCHASE_RECEIPT'
    | 'PURCHASE_RETURN'
    | 'SALES_INVOICE'
    | 'SALES_RETURN'
    | 'SALES_FULFILLMENT'
    | 'SHIPMENT'
    | 'TRANSFER_DISPATCH'
    | 'TRANSFER_RECEIPT'
    | 'TRANSFER_EXCEPTION'
    | 'STOCK_COUNT'
    | 'STOCK_RECONCILIATION'
    | 'INVENTORY_REVERSAL'
    | 'MANUAL';
  entityId?: string | null;
  documentNumber: string;
  subDocumentNumber?: string | null;
  status?: string | null;
  routePath?: string | null;
  secondaryRoutePath?: string | null;
}

export type InventoryTransactionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'POSTED'
  | 'REVERSED'
  | 'CANCELLED';

export type TransactionDirection = 'IN' | 'OUT';

export type ReservationStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'PARTIALLY_RELEASED'
  | 'RELEASED'
  | 'EXPIRED'
  | 'CANCELLED';

export type ReservationReferenceType =
  | 'SALES_ORDER'
  | 'POS_ORDER'
  | 'TRANSFER_ORDER'
  | 'MANUAL';

export type ReconciliationStatus =
  | 'IN_PROGRESS'
  | 'BALANCED'
  | 'DISCREPANCY_DETECTED'
  | 'RESOLVED'
  | 'CANCELLED';

// --- Stock Balance DTOs ---

export interface StockBalanceDTO {
  id: string;
  companyId: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string;
  stockUomName: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  branchId?: string;
  branchName?: string;
  warehouseStatusCode?: string;
  categoryName?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  stockStatus: StockStatus;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  reorderPoint?: string | null;
  minStock?: string | null;
  maxStock?: string | null;
  isLowStock?: boolean;
  isOutOfStock?: boolean;
  unitCost?: string | null;
  totalValuation?: string | null;
  updatedAt: string;
}

export interface StockBalanceDimensionsDTO {
  locations: Array<{
    locationId: string;
    locationCode: string;
    locationName: string | null;
    quantityOnHand: string;
    quantityReserved: string;
    quantityAvailable: string;
  }>;
  batches: Array<{
    batchId: string;
    batchNumber: string;
    expiryDate: string | null;
    stockStatus: StockStatus;
    quantityOnHand: string;
  }>;
  serials: Array<{
    id: string;
    serialNumber: string;
    status: string;
    locationCode: string | null;
  }>;
  reorderPolicy: {
    minStock: string;
    safetyStock: string;
    reorderPoint: string;
    maxStock: string;
    planningMethod: string;
  } | null;
}

export interface StockKPISummary {
  totalItemsTracked: number;
  totalQuantityOnHand: string;
  totalQuantityReserved: string;
  totalQuantityAvailable: string;
  lowStockCount: number;
  outOfStockCount: number;
  inTransitQuantity: string;
  quarantinedQuantity: string;
  damagedQuantity: string;
}

export interface PaginatedStockBalancesResponse {
  data: StockBalanceDTO[];
  pagination: {
    page: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
  };
  kpi: StockKPISummary;
}

export interface StockBalanceFilter {
  companyId?: string;
  branchId?: string;
  warehouseId?: string;
  locationId?: string;
  categoryId?: string;
  inventoryItemId?: string;
  batchId?: string;
  stockStatus?: StockStatus;
  stockLevel?: StockLevelFilter;
  includeInactiveWarehouses?: boolean;
  search?: string;
  lowStockOnly?: boolean;
  outOfStockOnly?: boolean;
  page?: number;
  pageSize?: number;
  sortBy?: 'itemName' | 'inventoryCode' | 'warehouseName' | 'onHand' | 'reserved' | 'available' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

// --- Store Availability DTOs ---

export interface WarehouseStockContribution {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  priority: number;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
}

export interface ItemStoreAvailability {
  inventoryItemId: string;
  inventoryCode: string;
  productVariantId: string;
  stockUomName: string;
  totalStoreAvailable: string;
  totalStoreOnHand: string;
  totalStoreReserved: string;
  warehouseBreakdown?: WarehouseStockContribution[];
}

export interface StoreAvailabilityResponse {
  storeId: string;
  storeName: string;
  queriedAt: string;
  authorizedWarehousesCount: number;
  items: ItemStoreAvailability[];
}

export interface WarehouseSplitAllocation {
  warehouseId: string;
  warehouseName: string;
  priority: number;
  allocatedQuantity: string;
}

export interface ItemAllocationPlan {
  inventoryItemId: string;
  requestedQuantity: string;
  totalAllocatedQuantity: string;
  isFullyAllocated: boolean;
  unallocatedQuantity: string;
  splits: WarehouseSplitAllocation[];
}

export interface StoreOrderAllocationPlan {
  storeId: string;
  orderReference: string;
  canFulfillCompletely: boolean;
  allocations: ItemAllocationPlan[];
}

// --- Posting Engine DTOs ---

export interface PostTransactionLineInput {
  inventoryItemId: string;
  warehouseId: string;
  locationId?: string | null;
  batchId?: string | null;
  stockStatus?: StockStatus;
  quantity: string;
  direction: TransactionDirection;
  unitCost?: string | null;
  notes?: string | null;
  serialNumbers?: string[];
}

export interface PostInventoryTransactionRequest {
  companyId: string;
  warehouseId: string;
  destinationWarehouseId?: string | null;
  transactionType: InventoryTransactionType;
  transactionNumber?: string;
  transactionDate?: string;
  referenceType?: string | null;
  referenceId?: string | null;
  notes?: string | null;
  idempotencyKey: string;
  reversedTransactionId?: string | null;
  lines: PostTransactionLineInput[];
  allowNegativeOverride?: boolean;
  negativeOverrideReason?: string;
}

export interface PostInventoryTransactionResult {
  success: boolean;
  transactionId: string;
  transactionNumber: string;
  status: InventoryTransactionStatus;
  postedAt: string;
  idempotentReplay: boolean;
  affectedBalancesCount: number;
  ledgerEntriesCount: number;
  ledgerEntryIds: string[];
}

export interface TransferDispatchLineInput {
  inventoryItemId: string;
  quantity: string;
  originLocationId?: string | null;
  batchId?: string | null;
  serialNumbers?: string[];
  notes?: string | null;
}

export interface TransferDispatchRequest {
  companyId: string;
  originWarehouseId: string;
  destinationWarehouseId: string;
  referenceType?: string | null;
  referenceId?: string | null;
  idempotencyKey: string;
  notes?: string | null;
  lines: TransferDispatchLineInput[];
}

export interface TransferReceiptLineInput {
  inventoryItemId: string;
  quantityReceivedIntact: string;
  quantityDamaged?: string;
  quantityShortage?: string;
  destinationLocationId?: string | null;
  damagedLocationId?: string | null;
  batchId?: string | null;
  serialNumbers?: string[];
  damageNotes?: string | null;
  shortageNotes?: string | null;
}

export interface TransferReceiptRequest {
  companyId: string;
  dispatchTransactionId: string;
  destinationWarehouseId: string;
  idempotencyKey: string;
  notes?: string | null;
  lines: TransferReceiptLineInput[];
}

export interface TransferReturnToSourceRequest {
  companyId: string;
  dispatchTransactionId: string;
  recallReason: string;
  idempotencyKey: string;
}

export type TransferDispatchReceiptStatus =
  | 'PENDING'
  | 'PARTIALLY_RECEIVED'
  | 'FULLY_RECEIVED'
  | 'RETURNED_TO_SOURCE';

export interface TransferDispatchReceiptLineSummaryDTO {
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string | null;
  uomCode: string | null;
  batchId: string | null;
  batchNumber: string | null;
  originLocationCode: string | null;
  quantityDispatched: string;
  quantityReceivedIntact: string;
  quantityReceivedDamaged: string;
  quantityShortage: string;
  quantityReturnedToSource: string;
  quantityRemainingInTransit: string;
}

export interface TransferReceiptHistoryLineDTO {
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  batchNumber: string | null;
  locationCode: string | null;
  quantityIntact: string;
  quantityDamaged: string;
  quantityShortage: string;
  quantityReturned?: string;
  notes: string | null;
}

export interface TransferReceiptHistoryEntryDTO {
  id: string;
  transactionNumber: string;
  status: InventoryTransactionStatus;
  transactionDate: string;
  postedAt: string | null;
  postedByEmployeeName: string | null;
  notes: string | null;
  isRecall?: boolean;
  totalIntact: string;
  totalDamaged: string;
  totalShortage: string;
  totalReturned?: string;
  lines: TransferReceiptHistoryLineDTO[];
}

export interface TransferDispatchOrderDetailDTO {
  id: string;
  transactionNumber: string;
  status: InventoryTransactionStatus;
  transactionDate: string;
  postedAt: string | null;
  referenceId: string | null;
  notes: string | null;
  originWarehouse: {
    id: string;
    name: string;
    warehouseCode: string;
  };
  destinationWarehouse: {
    id: string;
    name: string;
    warehouseCode: string;
  };
  receiptStatus: TransferDispatchReceiptStatus;
  totalDispatchedQty: string;
  totalClearedQty: string;
  totalRemainingInTransitQty: string;
  receiptsCount: number;
  lines: TransferDispatchReceiptLineSummaryDTO[];
  receipts: TransferReceiptHistoryEntryDTO[];
}

export interface RelocateStockRequest {
  companyId: string;
  warehouseId: string;
  inventoryItemId: string;
  sourceLocationId: string;
  destinationLocationId: string;
  quantity: string;
  stockStatus?: StockStatus;
  batchId?: string | null;
  serialNumbers?: string[];
  idempotencyKey: string;
  notes?: string | null;
}

export interface IStockPostingEngine {
  postTransaction(
    request: PostInventoryTransactionRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
  reverseTransaction(
    request: ReverseTransactionRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
  postTransferDispatch(
    request: TransferDispatchRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
  postTransferReceipt(
    request: TransferReceiptRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
  postTransferReturnToSource(
    request: TransferReturnToSourceRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
  postRelocation(
    request: RelocateStockRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult>;
}

export interface IStockReservationsService {
  createReservation(
    requestInput: CreateReservationRequest,
    actorEmployeeId?: string
  ): Promise<ReservationDTO>;
  fulfillReservation(
    requestInput: FulfillReservationRequest,
    actorEmployeeId?: string
  ): Promise<ReservationDTO>;
  releaseReservation(
    requestInput: ReleaseReservationRequest,
    actorEmployeeId?: string
  ): Promise<ReservationDTO>;
  getReservationById(
    reservationId: string,
    companyId: string
  ): Promise<ReservationDTO>;
  expireOverdueReservations(): Promise<{ expiredCount: number; releasedBalancesCount: number }>;
}

export interface ReverseTransactionRequest {
  transactionId: string;
  reversalReason: string;
  idempotencyKey: string;
}

// --- Stock Reservation DTOs ---

export interface ReservationLineInput {
  inventoryItemId: string;
  warehouseId: string;
  locationId?: string | null;
  batchId?: string | null;
  quantityRequested: string;
}

export interface CreateReservationRequest {
  companyId: string;
  referenceType: ReservationReferenceType;
  referenceId?: string | null;
  expiresAt: string;
  notes?: string | null;
  lines: ReservationLineInput[];
  allowPartialAllocation?: boolean;
}

export interface FulfillReservationLineInput {
  reservationLineId: string;
  quantityToFulfill: string;
}

export interface FulfillReservationRequest {
  reservationId: string;
  idempotencyKey: string;
  lines: FulfillReservationLineInput[];
  notes?: string;
}

export interface ReleaseReservationLineInput {
  reservationLineId: string;
  quantityToRelease: string;
}

export interface ReleaseReservationRequest {
  reservationId: string;
  lines?: ReleaseReservationLineInput[];
  reason: string;
}

export interface ReservationLineDTO {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku?: string | null;
  uomCode?: string | null;
  uomName?: string | null;
  warehouseId: string;
  warehouseName: string;
  warehouseCode?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  locationName?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  batchExpiryDate?: string | null;
  quantityRequested: string;
  quantityReserved: string;
  quantityFulfilled: string;
  quantityReleased: string;
  quantityRemaining: string;
}

export interface ReservationReferenceSummary {
  entityType: 'SALES_ORDER' | 'TRANSFER_ORDER';
  entityId: string;
  documentNumber: string;
  status: string;
  subtitle?: string | null;
  routePath: string;
}

export interface ReservationDTO {
  id: string;
  companyId: string;
  reservationNumber: string;
  referenceType: ReservationReferenceType;
  referenceId?: string | null;
  status: ReservationStatus;
  expiresAt: string;
  notes?: string | null;
  createdByEmployeeName?: string | null;
  cancelledByEmployeeName?: string | null;
  createdAt: string;
  updatedAt: string;
  referenceSummary?: ReservationReferenceSummary | null;
  lines: ReservationLineDTO[];
}

// --- Inventory Ledger DTOs ---

export interface InventoryLedgerFilter {
  companyId?: string;
  warehouseId?: string;
  locationId?: string;
  inventoryItemId?: string;
  batchId?: string;
  stockStatus?: StockStatus;
  direction?: TransactionDirection;
  category?: MovementCategory;
  transactionType?: InventoryTransactionType;
  transitView?: TransitViewFilter;
  transactionId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  cursor?: string;
  pageSize?: number;
}

export interface InventoryLedgerEntryDTO {
  id: string;
  companyId: string;
  transactionId: string;
  transactionNumber: string;
  transactionType: string;
  transactionStatus: InventoryTransactionStatus;
  transactionLineId: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string;
  stockUomCode?: string | null;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  isVirtualTransit: boolean;
  destinationWarehouseId?: string | null;
  destinationWarehouseName?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  stockStatus: string;
  direction: 'IN' | 'OUT';
  quantityIn: string;
  quantityOut: string;
  quantityBefore: string;
  quantityAfter: string;
  unitCost?: string | null;
  totalCost?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  notes?: string | null;
  sourceDocument?: MovementSourceDocumentDTO | null;
  isReversed?: boolean;
  reversedTransactionId?: string | null;
  canReverse?: boolean;
  transactionDate: string;
  createdAt: string;
}

export interface InventoryLedgerSummaryDTO {
  totalMovements: number;
  totalInboundQuantity: string;
  totalOutboundQuantity: string;
  netQuantityDelta: string;
  transfersCount: number;
  adjustmentsAndReversalsCount: number;
  totalInboundValuation: string | null;
  totalOutboundValuation: string | null;
  activeInTransitUnits: string;
  activeInTransitTransfersCount: number;
  overdueInTransitCount: number;
  inTransitSlaHours: number;
}

export interface InventoryLedgerEntryDetailDTO extends InventoryLedgerEntryDTO {
  batchExpiryDate?: string | null;
  locationName?: string | null;
  lineNotes?: string | null;
  serialNumbers: Array<{
    id: string;
    serialNumber: string;
    status: string;
  }>;
  actors: {
    createdBy?: string | null;
    submittedBy?: string | null;
    approvedBy?: string | null;
    postedBy?: string | null;
  };
  postedAt?: string | null;
  idempotencyKey?: string | null;
  reversedTransaction?: {
    id: string;
    transactionNumber: string;
    transactionType: string;
  } | null;
  reversedByTransaction?: {
    id: string;
    transactionNumber: string;
    postedAt?: string | null;
  } | null;
  siblingEntries: Array<{
    id: string;
    warehouseId: string;
    warehouseName: string;
    warehouseCode: string;
    isVirtualTransit: boolean;
    direction: 'IN' | 'OUT';
    stockStatus: string;
    quantityIn: string;
    quantityOut: string;
    quantityBefore: string;
    quantityAfter: string;
    locationCode?: string | null;
    batchNumber?: string | null;
  }>;
  transferContext?: {
    transferId: string;
    transferNumber: string;
    transferStatus: string;
    sourceWarehouseName: string;
    destinationWarehouseName: string;
    dispatchNumber?: string | null;
    carrierName?: string | null;
    driverName?: string | null;
    vehicleNumber?: string | null;
    trackingNumber?: string | null;
    receiptNumber?: string | null;
    exceptionId?: string | null;
    exceptionNumber?: string | null;
    exceptionCategory?: string | null;
    exceptionStatus?: string | null;
  } | null;
  reversalBlockedReason?: string | null;
}

export interface LedgerCsvExportResponse {
  filename: string;
  csvContent: string;
  rowCount: number;
}

export interface PaginatedLedgerResponse {
  data: InventoryLedgerEntryDTO[];
  nextCursor?: string | null;
  totalEstimatedCount?: number;
}

export interface ReconstructBalanceQuery {
  inventoryItemId: string;
  warehouseId: string;
  asOfTimestamp: string;
  locationId?: string;
  batchId?: string;
  stockStatus?: StockStatus;
}

export interface HistoricalBalanceReconstruction {
  inventoryItemId: string;
  inventoryCode: string;
  warehouseId: string;
  warehouseName: string;
  asOfTimestamp: string;
  calculatedHistoricalOnHand: string;
  totalQuantityIn: string;
  totalQuantityOut: string;
  ledgerEntriesAnalyzed: number;
  latestLedgerEntryId?: string | null;
}

// --- Stock Reconciliation DTOs ---

export interface StartReconciliationRequest {
  companyId: string;
  warehouseId: string;
  inventoryItemIds?: string[];
  notes?: string;
}

export interface RecordPhysicalCountInput {
  reconciliationLineId: string;
  physicalCountedQty: string;
  notes?: string;
}

export interface SubmitReconciliationCountsRequest {
  reconciliationId: string;
  counts: RecordPhysicalCountInput[];
}

export interface ApproveReconciliationAdjustmentRequest {
  reconciliationId: string;
  idempotencyKey: string;
  approvalNotes: string;
}

export interface ReconciliationLineDTO {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  stockStatus: string;
  balanceOnHand: string;
  ledgerCalculatedOnHand: string;
  physicalCountedQty?: string | null;
  varianceQuantity: string;
  hasVariance: boolean;
  isResolved: boolean;
}

export interface ReconciliationDTO {
  id: string;
  companyId: string;
  reconciliationNumber: string;
  warehouseId: string;
  warehouseName: string;
  reconciliationDate: string;
  status: ReconciliationStatus;
  totalItemsChecked: number;
  discrepantItemsCount: number;
  executedByEmployeeName?: string | null;
  approvedByEmployeeName?: string | null;
  resolvedTransactionId?: string | null;
  notes?: string | null;
  createdAt: string;
  lines: ReconciliationLineDTO[];
}

// --- Unified In-Transit Shipments Workbench DTOs ---

export type InTransitSourceType = 'STANDALONE_DISPATCH' | 'FORMAL_TRANSFER';

export type InTransitStatusView =
  | 'ACTIVE'
  | 'PENDING'
  | 'PARTIAL'
  | 'OVERDUE'
  | 'SETTLED'
  | 'ALL';

export type InTransitShipmentStatus =
  | 'PENDING'
  | 'PARTIALLY_RECEIVED'
  | 'FULLY_RECEIVED'
  | 'RETURNED_TO_SOURCE'
  | 'UNDER_INVESTIGATION';

export interface InTransitShipmentLineDTO {
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  sku: string | null;
  uomCode: string | null;
  batchId: string | null;
  batchNumber: string | null;
  originLocationCode: string | null;
  quantityDispatched: string;
  quantityReceivedIntact: string;
  quantityReceivedDamaged: string;
  quantityShortage: string;
  quantityReturnedToSource: string;
  quantityRemainingInTransit: string;
}

export interface InTransitWarehouseRefDTO {
  id: string;
  name: string;
  warehouseCode: string;
  branchId: string | null;
  branchName: string | null;
}

export interface InTransitShipmentDTO {
  id: string;
  sourceType: InTransitSourceType;
  documentNumber: string;
  formalTransferId: string | null;
  formalTransferStatus: string | null;
  referenceId: string | null;
  dispatchedAt: string;
  ageHours: number;
  isOverdue: boolean;
  slaHours: number;
  originWarehouse: InTransitWarehouseRefDTO;
  destinationWarehouse: InTransitWarehouseRefDTO;
  status: InTransitShipmentStatus;
  totalDispatchedQty: string;
  totalClearedQty: string;
  totalRemainingInTransitQty: string;
  progressPercent: number;
  receiptsCount: number;
  canReceive: boolean;
  canRecallToSource: boolean;
  notes: string | null;
  lines: InTransitShipmentLineDTO[];
}

export interface InTransitKPISummary {
  activeShipmentsCount: number;
  totalUnitsInTransit: string;
  overdueShipmentsCount: number;
  partialReceiptsCount: number;
  settledLast30DaysCount: number;
  slaHours: number;
}

export interface InTransitShipmentsFilter {
  companyId?: string;
  statusView?: InTransitStatusView;
  sourceType?: InTransitSourceType;
  branchId?: string;
  originWarehouseId?: string;
  destinationWarehouseId?: string;
  search?: string;
  limit?: number;
}

export interface InTransitShipmentsResponse {
  data: InTransitShipmentDTO[];
  kpi: InTransitKPISummary;
}


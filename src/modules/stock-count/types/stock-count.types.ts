/**
 * Stock Count & Stocktaking Domain Types, Enums and DTOs
 * Feature: 019-stock-count-management (T002)
 */

export type InventoryCountType =
  | 'FULL_PHYSICAL'
  | 'PARTIAL'
  | 'CYCLE'
  | 'SURPRISE'
  | 'LOCATION'
  | 'BATCH'
  | 'SERIAL';

export type StockCountLockMode =
  | 'HARD_FREEZE'
  | 'SOFT_LOCK'
  | 'SNAPSHOT_COUNT';

export type StockCountLockStatus =
  | 'ACTIVE'
  | 'RELEASED'
  | 'OVERRIDDEN';

export type StockCountSessionStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'RELEASED'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COUNT_COMPLETED'
  | 'UNDER_REVIEW'
  | 'RECOUNT_REQUIRED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'POSTED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'REJECTED';

export type StockCountRecountStatus =
  | 'NONE'
  | 'REQUESTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'RESOLVED';

export type VarianceInvestigationStatus =
  | 'NOT_REQUIRED'
  | 'PENDING'
  | 'INVESTIGATING'
  | 'RESOLVED_NORMAL'
  | 'RESOLVED_SHRINKAGE'
  | 'RESOLVED_DATA_ERROR';

export type RootCauseCategory =
  | 'THEFT_SHRINKAGE'
  | 'DAMAGED_UNRECORDED'
  | 'RECEIVING_MISCOUNT'
  | 'WRONG_PICKING'
  | 'DATA_ENTRY_ERROR'
  | 'UNRECORDED_TRANSFER'
  | 'OTHER';

export type CountAutomationTriggerType =
  | 'SCHEDULED_RECURRING'
  | 'ABC_CLASSIFICATION'
  | 'REPEATED_ADJUSTMENT_TRIGGER'
  | 'HIGH_VALUE_MOVEMENT_TRIGGER'
  | 'SAFETY_STOCK_VIOLATION_TRIGGER';

export interface CountPlanScopeDTO {
  id?: string;
  planId?: string;
  warehouseId: string;
  warehouseName?: string;
  zoneId?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  productId?: string | null;
  productName?: string | null;
  variantId?: string | null;
}

export interface CountPlanDTO {
  id: string;
  companyId: string;
  planNumber: string;
  name: string;
  description?: string | null;
  countType: InventoryCountType;
  defaultLockMode: StockCountLockMode;
  isBlindCount: boolean;
  varianceThresholdQty?: string | null;
  varianceThresholdPct?: string | null;
  varianceThresholdVal?: string | null;
  recountThresholdPct?: string | null;
  recountThresholdVal?: string | null;
  requireSegregation: boolean;
  cronSchedule?: string | null;
  isActive: boolean;
  scopes?: CountPlanScopeDTO[];
  scopesCount: number;
  activeSessionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CountSessionScopeDTO {
  id?: string;
  sessionId?: string;
  locationId?: string | null;
  locationCode?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  productId?: string | null;
  productName?: string | null;
  variantId?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
}

export interface CountSessionSummaryDTO {
  id: string;
  sessionNumber: string;
  name: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  countType: InventoryCountType;
  lockMode: StockCountLockMode;
  status: StockCountSessionStatus;
  isBlindCount: boolean;
  scheduledStartDate?: string | null;
  scheduledEndDate?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  approvedAt?: string | null;
  postedAt?: string | null;
  totalItemsCounted: number;
  discrepantItemsCount: number;
  totalVarianceQuantity: string;
  totalVarianceValue: string;
  lockStatus?: 'ACTIVE' | 'RELEASED' | 'NONE';
  supervisorEmployeeId?: string | null;
  supervisorName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CountSessionDetailDTO extends CountSessionSummaryDTO {
  planId?: string | null;
  planNumber?: string | null;
  planName?: string | null;
  scopes: CountSessionScopeDTO[];
  notes?: string | null;
  cancellationReason?: string | null;
  reopenReason?: string | null;
  adjustmentTransactionId?: string | null;
  adjustmentTransactionNumber?: string | null;
  approvedByEmployeeId?: string | null;
  approvedByName?: string | null;
  postedByEmployeeId?: string | null;
  postedByName?: string | null;
}

export interface OperationalLockEvaluationResult {
  isLocked: boolean;
  lockMode?: StockCountLockMode;
  sessionId?: string;
  sessionNumber?: string;
  warehouseId?: string;
  warehouseName?: string;
  affectedScopeType: 'WAREHOUSE' | 'LOCATION' | 'ITEM';
  actionPermitted: boolean;
  requiresSupervisorOverride: boolean;
  blockReason?: string;
}

export interface ActivePosLockNotificationDTO {
  sessionId: string;
  sessionNumber: string;
  warehouseId: string;
  warehouseName: string;
  countType: InventoryCountType;
  lockMode: StockCountLockMode;
  startedAt: string;
  expectedCompletion?: string | null;
  restrictedOperations: string[];
}

export interface BlindCountTaskItemDTO {
  id: string;
  sessionId: string;
  inventoryItemId: string;
  sku: string;
  productName: string;
  barcode?: string | null;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  requiresSerial: boolean;
  unitOfMeasure: string;
  countedQuantity?: string | null;
  isCounted: boolean;
  roundNumber: number;
}

export interface SupervisorCountItemDTO extends BlindCountTaskItemDTO {
  expectedQuantity: string;
  systemQuantityOnHand: string;
  quantityReserved: string;
  varianceQuantity?: string | null;
  varianceValue?: string | null;
  requiresRecount: boolean;
}

export interface VarianceRoundEntryDTO {
  roundNumber: number;
  counterId: string;
  counterName: string;
  countedQuantity: string;
  scannedBarcode?: string | null;
  deviceInfo?: string | null;
  createdAt: string;
}

export interface VarianceLineDTO {
  id: string;
  sessionId: string;
  snapshotItemId: string;
  inventoryItemId: string;
  sku: string;
  productName: string;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  stockStatus: string;
  snapshotQuantity: string;
  subsequentMovements: string;
  expectedQuantity: string;
  finalCountedQuantity: string;
  varianceQuantity: string;
  variancePercentage: string;
  unitCost: string;
  varianceValue: string;
  requiresRecount: boolean;
  recountStatus: StockCountRecountStatus;
  investigationStatus: VarianceInvestigationStatus;
  investigationNotes?: string | null;
  resolutionReason?: string | null;
  roundsHistory: VarianceRoundEntryDTO[];
}

export interface PostCountAdjustmentResult {
  success: boolean;
  sessionId: string;
  adjustmentTransactionId: string;
  adjustmentTransactionNumber: string;
  idempotentReplay: boolean;
  postedAt: string;
  affectedBalancesCount: number;
  ledgerEntriesCount: number;
  totalSurplusQuantity: string;
  totalShortageQuantity: string;
  netAdjustmentValue: string;
}

export interface CountAutomationRuleDTO {
  id: string;
  companyId: string;
  name: string;
  description?: string | null;
  triggerType: CountAutomationTriggerType;
  planId: string;
  planName: string;
  targetWarehouseId: string;
  targetWarehouseName: string;
  cronSchedule?: string | null;
  conditions: Record<string, unknown>;
  isActive: boolean;
  lastRunAt?: string | null;
  lastRunStatus?: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  generatedSessionsCount: number;
}

export interface InventoryAccuracyReportDTO {
  overallAccuracyRate: string;
  totalItemsChecked: number;
  exactMatchItemsCount: number;
  discrepantItemsCount: number;
  totalSurplusValue: string;
  totalShortageValue: string;
  netVarianceValue: string;
  accuracyByCategory: Array<{
    categoryId: string;
    categoryName: string;
    accuracyRate: string;
    itemsCount: number;
  }>;
  accuracyByWarehouse: Array<{
    warehouseId: string;
    warehouseName: string;
    accuracyRate: string;
  }>;
}

export interface InventoryShrinkageReportDTO {
  totalShrinkageQuantity: string;
  totalShrinkageValue: string;
  topLossItems: Array<{
    inventoryItemId: string;
    sku: string;
    productName: string;
    shortageQuantity: string;
    unitCost: string;
    totalLossValue: string;
    suspectedRootCause?: string;
  }>;
}

export interface PosLockImpactReportDTO {
  totalLocksCount: number;
  averageLockDurationMinutes: number;
  locks: Array<{
    lockId: string;
    sessionNumber: string;
    warehouseName: string;
    lockMode: string;
    activatedAt: string;
    releasedAt?: string | null;
    durationMinutes: number;
    blockedCheckoutAttemptsCount: number;
    affectedStores: string[];
    releasedBy?: string | null;
  }>;
}

export interface EmployeeCountingPerformanceDTO {
  employeeId: string;
  employeeName: string;
  totalItemsCounted: number;
  totalSessionsParticipated: number;
  recountsTriggeredCount: number;
  recountAccuracyPercentage: string;
  averageCountTimeSeconds?: number;
}

export interface CountAuditLogDTO {
  id: string;
  sessionId: string;
  fromStatus: string | null;
  toStatus: string;
  action: string;
  actorEmployeeId?: string | null;
  actorName?: string | null;
  reason?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface LogCountTransitionParams {
  sessionId: string;
  fromStatus: string | null;
  toStatus: string;
  action?: string;
  actorEmployeeId?: string | null;
  reason?: string | null;
  notes?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Inventory Balance Transfer Module — Domain Types & Interfaces
 * Feature: 011-inventory-transfers (T002)
 */

export type TransferStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PARTIALLY_PICKED'
  | 'PICKED'
  | 'PARTIALLY_DISPATCHED'
  | 'IN_TRANSIT'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'UNDER_INVESTIGATION'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';

export type TransferPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type PickingStatus = 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type DispatchStatus = 'DISPATCHED' | 'PARTIALLY_RECEIVED' | 'FULLY_RECEIVED';

export type ReceiptStatus = 'RECEIVED' | 'EXCEPTION_PENDING' | 'RECONCILED';

export type TransferExceptionCategory =
  | 'SHORTAGE'
  | 'OVERAGE'
  | 'DAMAGED_GOODS'
  | 'WRONG_PRODUCT'
  | 'WRONG_BATCH'
  | 'WRONG_SERIAL';

export type ExceptionStatus =
  | 'OPEN'
  | 'UNDER_INVESTIGATION'
  | 'RESOLUTION_PROPOSED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED';

export type ExceptionResolution =
  | 'CONFIRMED_CARRIER_LOSS'
  | 'CONFIRMED_TRANSIT_THEFT'
  | 'LATE_DELIVERY_LOCATED'
  | 'RETURN_TO_SOURCE'
  | 'RECEIVING_COUNT_ERROR'
  | 'INVENTORY_WRITE_OFF';

export interface CreateTransferItemInput {
  inventoryItemId: string;
  productVariantId: string;
  uomId: number | string;
  quantityRequested: string;
  notes?: string;
}

export interface CreateTransferRequestInput {
  companyId: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  priority?: TransferPriority;
  reason?: string;
  notes?: string;
  expectedDispatchDate?: string;
  expectedReceiptDate?: string;
  items: CreateTransferItemInput[];
  idempotencyKey: string;
}

export interface UpdateDraftTransferRequestInput {
  transferId: string;
  sourceWarehouseId?: string;
  destinationWarehouseId?: string;
  priority?: TransferPriority;
  reason?: string;
  notes?: string;
  expectedDispatchDate?: string;
  expectedReceiptDate?: string;
  items?: CreateTransferItemInput[];
}

export interface SubmitTransferRequestInput {
  transferId: string;
  idempotencyKey: string;
  notes?: string;
}

export interface ApproveTransferRequestInput {
  transferId: string;
  comments?: string;
  idempotencyKey: string;
  approvalLevel?: number;
  lineApprovals?: Array<{
    transferItemId: string;
    quantityApproved: string;
  }>;
}

export interface RejectTransferRequestInput {
  transferId: string;
  reason: string;
  idempotencyKey: string;
}

export interface ReturnTransferForCorrectionInput {
  transferId: string;
  feedback: string;
  idempotencyKey: string;
}

export interface CancelTransferRequestInput {
  transferId: string;
  cancellationReason: string;
  idempotencyKey: string;
}

export interface CloseRemainingTransferBalanceInput {
  transferId: string;
  reason: string;
  idempotencyKey: string;
  transferItemIds?: string[];
}

export interface TransferItemDTO {
  id: string;
  transferId: string;
  inventoryItemId: string;
  inventoryCode?: string;
  productVariantId: string;
  variantName?: string;
  sku?: string;
  uomId: number;
  uomCode?: string;
  quantityRequested: string;
  quantityApproved: string;
  quantityPicked: string;
  quantityDispatched: string;
  quantityReceivedGood: string;
  quantityReceivedDamaged: string;
  quantityReconciledLoss: string;
  quantityCancelled: string;
  quantityRemainingToDispatch: string;
  quantityInTransit: string;
  unitCost: string | null;
  notes: string | null;
}

export interface TransferStatusHistoryDTO {
  id: string;
  transferId: string;
  fromStatus: string | null;
  toStatus: string;
  action: string;
  actorEmployeeId: string | null;
  actorEmployeeName?: string | null;
  comments: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface TransferDTO {
  id: string;
  companyId: string;
  transferNumber: string;
  sourceWarehouseId: string;
  sourceWarehouseName?: string;
  destinationWarehouseId: string;
  destinationWarehouseName?: string;
  status: TransferStatus;
  priority: TransferPriority;
  reason: string | null;
  notes: string | null;
  expectedDispatchDate: string | null;
  expectedReceiptDate: string | null;
  requestedByEmployeeId: string;
  requestedByEmployeeName?: string;
  submittedAt: string | null;
  approvedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  idempotencyKey: string | null;
  createdAt: string;
  updatedAt: string;
  items: TransferItemDTO[];
  statusHistory?: TransferStatusHistoryDTO[];
}

export interface TransferSettingDTO {
  id: number;
  companyId: string;
  transitWarehouseId: string;
  transitWarehouseCode?: string;
  transitWarehouseName?: string;
  allowPartialDispatch: boolean;
  allowPartialReceipt: boolean;
  allowOverReceipt: boolean;
  requirePhotoOnDamage: boolean;
  defaultAgingSlaHours: number;
  approvalPolicyId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransferDashboardMetricsDTO {
  pendingApprovalCount: number;
  readyToDispatchCount: number;
  inTransitCount: number;
  openInvestigationsCount: number;
  completedCount: number;
  overdueInTransitCount: number;
}


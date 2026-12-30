/**
 * Fulfillment & Shipment Management Domain Types & DTOs
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/types/fulfillment.types
 */

// ==========================================
// 1. Domain Enums
// ==========================================

export type FulfillmentStatus =
  | 'DRAFT'
  | 'PENDING_ALLOCATION'
  | 'ALLOCATED'
  | 'WAITING_STOCK'
  | 'RESERVED'
  | 'PICKING'
  | 'PICKED'
  | 'QUALITY_CHECK'
  | 'QUALITY_FAILED'
  | 'QUALITY_PASSED'
  | 'PACKING'
  | 'PACKED'
  | 'READY_FOR_DISPATCH'
  | 'READY_FOR_PICKUP'
  | 'DISPATCHED'
  | 'PARTIALLY_FULFILLED'
  | 'COMPLETED'
  | 'CANCELLED';

export type FulfillmentPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type PickingTaskStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type QualityInspectionOutcome =
  | 'PASSED'
  | 'PARTIALLY_PASSED'
  | 'FAILED'
  | 'PENDING_REINSPECTION';

export type PackageType = 'BOX' | 'PALLET' | 'ENVELOPE' | 'CRATE' | 'CUSTOM';

export type ShipmentType =
  | 'COURIER_DELIVERY'
  | 'COMPANY_DELIVERY'
  | 'CUSTOMER_PICKUP'
  | 'INTERNAL_TRANSFER_DELIVERY';

export type ShipmentStatus =
  | 'DRAFT'
  | 'READY_FOR_DISPATCH'
  | 'PENDING_PROVIDER'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'DELIVERY_FAILED'
  | 'DELIVERED'
  | 'AWAITING_REVIEW'
  | 'RETURNED'
  | 'CANCELLED';

export type ExceptionType =
  | 'PICKING_SHORTAGE'
  | 'DAMAGED_STOCK'
  | 'QUALITY_FAILURE'
  | 'RESERVATION_CONFLICT'
  | 'DELIVERY_FAILED'
  | 'FLEETBASE_SYNC_FAILED'
  | 'COUNT_LOCK_BLOCKED';

export type ExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ExceptionStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'IGNORED';

export type FulfillmentExceptionStatus = ExceptionStatus;

export type DeliveryReviewStatus = 'APPROVED' | 'REJECTED';

export type PosDeliveryMethod =
  | 'IMMEDIATE_SALE'
  | 'CUSTOMER_PICKUP'
  | 'STORE_DELIVERY'
  | 'COMPANY_DELIVERY'
  | 'EXTERNAL_COURIER'
  | 'PREPARE_LATER';

// ==========================================
// 2. Domain Entities & DTOs
// ==========================================

export interface AddressSnapshotDTO {
  recipientName: string;
  recipientPhone: string;
  secondaryPhone?: string | null;
  country: string;
  region?: string | null;
  city: string;
  district?: string | null;
  street: string;
  building?: string | null;
  floor?: string | null;
  apartment?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  deliveryInstructions?: string | null;
}

export interface FulfillmentLineItemDTO {
  id: string;
  fulfillmentId: string;
  salesOrderLineId: string;
  inventoryItemId: string;
  productName?: string;
  sku?: string;
  unitOfMeasureId: string;
  unitOfMeasureName?: string;
  baseUnitOfMeasureId: string;
  baseUnitOfMeasureName?: string;
  conversionFactor: number;
  stockReservationId?: string | null;
  requestedQuantity: number;
  reservedQuantity: number;
  pickedQuantity: number;
  acceptedQuantity: number;
  packedQuantity: number;
  issuedQuantity: number;
  cancelledQuantity: number;
  notes?: string | null;
}

export interface AllocationSplitDTO {
  warehouseId: string;
  warehouseName: string;
  allocatedLines: Array<{
    salesOrderLineId: string;
    inventoryItemId: string;
    requestedQuantity: number;
    allocatedQuantity: number;
    backorderedQuantity: number;
    stockReservationId?: string;
  }>;
}

export interface FulfillmentAllocationResponse {
  success: boolean;
  fulfillmentId: string;
  fulfillmentNumber: string;
  status: FulfillmentStatus;
  allocatedWarehouseId: string;
  splits?: AllocationSplitDTO[];
  hasBackorders: boolean;
  requiresCrossBranchApproval: boolean;
  reservationId?: string;
}

export interface FulfillmentDTO {
  id: string;
  companyId: string;
  branchId: string;
  warehouseId: string;
  warehouseName?: string;
  branchName?: string;
  salesOrderId: string;
  salesOrderNumber?: string;
  fulfillmentNumber: string;
  status: FulfillmentStatus;
  priority: FulfillmentPriority;
  sourceChannel?: string | null;
  posSessionId?: string | null;
  shippingAddressId?: string | null;
  crossBranchApproved: boolean;
  crossBranchApprovedById?: string | null;
  crossBranchApprovedByName?: string | null;
  crossBranchApprovedAt?: string | null;
  notes?: string | null;
  allocatedAt?: string | null;
  pickedAt?: string | null;
  packedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
  updatedAt: string;
  lines: FulfillmentLineItemDTO[];
  pickingTasksCount?: number;
  packagesCount?: number;
  shipmentsCount?: number;
}

export interface PickingTaskDTO {
  id: string;
  taskNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  warehouseId: string;
  warehouseName: string;
  status: PickingTaskStatus;
  assignedToEmployeeId?: string | null;
  assignedToEmployeeName?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  notes?: string | null;
  items: Array<{
    id: string;
    pickingTaskId: string;
    fulfillmentLineId: string;
    inventoryItemId: string;
    productName: string;
    sku: string;
    locationId?: string | null;
    locationCode?: string | null;
    batchId?: string | null;
    batchNumber?: string | null;
    requestedQuantity: number;
    pickedQuantity: number;
    shortageQuantity: number;
    damagedQuantity: number;
    serialsCount: number;
    serials?: string[];
    notes?: string | null;
  }>;
}

export interface QualityInspectionDTO {
  id: string;
  inspectionNumber: string;
  fulfillmentId: string;
  fulfillmentNumber?: string;
  roundNumber: number;
  inspectorEmployeeId?: string | null;
  inspectorEmployeeName?: string | null;
  overallOutcome: QualityInspectionOutcome;
  isManagerOverride: boolean;
  overrideByEmployeeId?: string | null;
  overrideByEmployeeName?: string | null;
  overrideReason?: string | null;
  inspectedAt: string;
  notes?: string | null;
  items: Array<{
    id: string;
    qualityInspectionId: string;
    fulfillmentLineId: string;
    productName?: string;
    sku?: string;
    checkedQuantity: number;
    passedQuantity: number;
    failedQuantity: number;
    failureReasonCode?: string | null;
    defectDescription?: string | null;
  }>;
}

export interface PackageDTO {
  id: string;
  packageNumber: string;
  packageBarcode: string;
  fulfillmentId: string;
  shipmentId?: string | null;
  packageType: PackageType;
  grossWeightKg?: number | null;
  netWeightKg?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  isLocked: boolean;
  packedByEmployeeId?: string | null;
  packedByEmployeeName?: string | null;
  packedAt: string;
  notes?: string | null;
  items: Array<{
    id: string;
    packageId: string;
    fulfillmentLineId: string;
    inventoryItemId: string;
    productName?: string;
    sku?: string;
    packedQuantity: number;
    unitOfMeasureId: string;
    unitOfMeasureName?: string;
  }>;
}

export interface ShipmentDTO {
  id: string;
  shipmentNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  branchId: string;
  companyId: string;
  shipmentType: ShipmentType;
  status: ShipmentStatus;
  deliveryMethodCode?: string | null;
  carrierCode?: string | null;
  trackingNumber?: string | null;
  fleetbaseOrderId?: string | null;
  assignedDriverEmployeeId?: string | null;
  assignedDriverEmployeeName?: string | null;
  goodsIssueTransactionId?: string | null;
  goodsIssueTransactionNumber?: string | null;
  deliveryFee: number;
  isLocked: boolean;
  pickupVerificationCode?: string | null;
  dispatchedAt?: string | null;
  deliveredAt?: string | null;
  notes?: string | null;
  addressSnapshot?: AddressSnapshotDTO | null;
  packagesCount: number;
  packages?: PackageDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface ProofOfDeliveryDTO {
  id: string;
  shipmentId: string;
  recipientName?: string | null;
  signatureAssetUrl?: string | null;
  signatureAssetSignedUrl?: string | null;
  photoAssetUrl?: string | null;
  photoAssetSignedUrl?: string | null;
  otpCode?: string | null;
  isOtpVerified: boolean;
  isManualConfirmed: boolean;
  confirmedByEmployeeId?: string | null;
  confirmedByEmployeeName?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  deliveryNotes?: string | null;
  recordedAt: string;
}

export interface DeliveryReviewDTO {
  id: string;
  shipmentId: string;
  reviewerEmployeeId: string;
  reviewerEmployeeName?: string;
  reviewStatus: DeliveryReviewStatus;
  rejectionReasonCode?: string | null;
  rejectionNotes?: string | null;
  reviewedAt: string;
}

export interface FulfillmentExceptionDTO {
  id: string;
  companyId: string;
  fulfillmentId: string;
  fulfillmentNumber?: string;
  exceptionType: ExceptionType;
  severity: ExceptionSeverity;
  status: ExceptionStatus;
  reportedByEmployeeId?: string | null;
  reportedByEmployeeName?: string | null;
  resolvedByEmployeeId?: string | null;
  resolvedByEmployeeName?: string | null;
  description: string;
  resolutionNotes?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface FulfillmentSettingsDTO {
  id: string;
  companyId: string;
  branchId?: string | null;
  warehouseId?: string | null;
  allowPartialFulfillment: boolean;
  autoAllocateOnConfirmation: boolean;
  requireQualityInspection: boolean;
  requireMultiPackagePacking: boolean;
  requireDeliveryReview: boolean;
  pod: {
    requireRecipientName: boolean;
    requireSignature: boolean;
    requirePhoto: boolean;
    requireOtp: boolean;
    allowManualConfirmation: boolean;
  };
  fleetbaseEnabled: boolean;
  fleetbaseAutoDispatch: boolean;
  fleetbaseHost?: string | null;
  allocationPrecedence?: string[];
  updatedAt: string;
}

export interface PosFulfillmentSummaryDTO {
  salesOrderId: string;
  orderNumber: string;
  fulfillmentId?: string;
  fulfillmentNumber?: string;
  shipmentId?: string;
  shipmentNumber?: string;
  status: string;
  deliveryMethod: PosDeliveryMethod;
  pickupVerificationCode?: string;
  isDirectDeduction: boolean;
}

export interface FleetbaseOrderSyncResult {
  success: boolean;
  shipmentId: string;
  fleetbaseOrderId: string;
  fleetbaseTrackingNumber?: string;
  dispatchStatus: 'PENDING' | 'DISPATCHED';
  customerId: string;
  destinationPlaceId: string;
}

export interface DriverTelemetryDTO {
  shipmentId: string;
  driverName: string;
  driverPhone?: string;
  vehicleDescription?: string;
  currentLatitude: number;
  currentLongitude: number;
  heading?: number;
  speed?: number;
  recordedAt: string;
}

export interface FulfillmentStatusHistoryDTO {
  id: string;
  fulfillmentId: string;
  previousStatus: FulfillmentStatus;
  newStatus: FulfillmentStatus;
  changedByEmployeeId?: string | null;
  changedByEmployeeName?: string | null;
  reason?: string | null;
  operationType: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface ShipmentStatusHistoryDTO {
  id: string;
  shipmentId: string;
  previousStatus: ShipmentStatus;
  newStatus: ShipmentStatus;
  changedByEmployeeId?: string | null;
  changedByEmployeeName?: string | null;
  externalEventId?: string | null;
  reason?: string | null;
  createdAt: string;
}

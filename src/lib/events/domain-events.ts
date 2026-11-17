export interface DomainEvent<TPayload = unknown> {
  id?: string
  eventType: string
  aggregateType: string
  aggregateId: string
  timestamp?: string
  payload: TPayload
}

export type OrderPlacedPayload = {
  orderId: string
  orderNumber: string
  storeId: string
  tableId?: string | null
  totalAmount: number
  itemCount: number
}

export type OrderStatusChangedPayload = {
  orderId: string
  orderNumber: string
  storeId: string
  previousStatus: string
  newStatus: string
}

export type StockDeductedPayload = {
  productId: string
  sku: string
  quantity: number
  remainingStock: number
  storeId: string
  reason: string
}

export type TableStatusChangedPayload = {
  tableId: string
  tableNumber: string
  storeId: string
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING'
}

export type CalendarEventScheduledPayload = {
  eventId: string
  storeId: string
  title: string
  start: string
  end: string
  eventType: 'MEETING' | 'STAFF_SHIFT' | 'RESERVATION' | 'MAINTENANCE' | 'OTHER'
}

export type PromotionLifecyclePayload = {
  companyId?: string
  promotionId: string
  promotionCode?: string
  code?: string
  promotionType?: string
  versionId?: string
  versionNumber?: number
  status?: string
  actorEmployeeId?: string | null
  approvedByEmployeeId?: string | null
  reason?: string | null
}

export type CouponGeneratedPayload = {
  companyId: string
  campaignId: string
  promotionId?: string
  generatedCount?: number
  count?: number
  actorEmployeeId?: string | null
}

export type CouponAssignedPayload = {
  companyId?: string
  couponId: string
  code?: string
  customerId: string
  actorEmployeeId?: string | null
}

export type CouponReservationPayload = {
  companyId?: string
  reservationId?: string
  reservationToken?: string
  couponId: string
  code?: string
  expiresAt?: string
  customerId?: string | null
  salesChannel?: string
  reason?: string | null
}

export type CouponRedeemedPayload = {
  companyId?: string
  redemptionId: string
  couponId: string
  code?: string
  promotionId: string
  promotionVersionId?: string
  salesOrderId?: string | null
  salesInvoiceId?: string | null
  discountAmount: string
}

export type PromotionAppliedPayload = {
  companyId?: string
  promotionApplicationId?: string
  promotionId?: string
  promotionVersionId?: string
  calculationReference?: string
  salesOrderId?: string | null
  salesInvoiceId?: string | null
  salesChannel?: string
  channel?: string
  branchId?: string
  discountAmount?: string
  totalDiscountAmount?: string
  appliedPromotionIds?: string[]
  couponCodeUsed?: string | null
}

export type PromotionReturnedPayload = {
  companyId: string
  salesReturnId: string
  salesInvoiceId?: string
  policyApplied?: string
  clawbackAmount?: string
  giftDeductionAmount?: string
  totalDiscountClawback?: string
  totalGiftDeduction?: string
  adjustedRefundTotal?: string
}

export type AppDomainEvent =
  | (DomainEvent<OrderPlacedPayload> & { eventType: 'order.placed' })
  | (DomainEvent<OrderStatusChangedPayload> & { eventType: 'order.status_changed' })
  | (DomainEvent<StockDeductedPayload> & { eventType: 'inventory.stock_deducted' })
  | (DomainEvent<TableStatusChangedPayload> & { eventType: 'restaurant.table_status_changed' })
  | (DomainEvent<CalendarEventScheduledPayload> & { eventType: 'calendar.event_scheduled' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.created' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.submitted' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.approved' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.rejected' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.published' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.paused' })
  | (DomainEvent<PromotionLifecyclePayload> & { eventType: 'promotion.expired' })
  | (DomainEvent<CouponGeneratedPayload> & { eventType: 'coupon.generated' })
  | (DomainEvent<CouponAssignedPayload> & { eventType: 'coupon.assigned' })
  | (DomainEvent<CouponReservationPayload> & { eventType: 'coupon.reserved' })
  | (DomainEvent<CouponRedeemedPayload> & { eventType: 'coupon.redeemed' })
  | (DomainEvent<CouponReservationPayload> & { eventType: 'coupon.released' })
  | (DomainEvent<PromotionAppliedPayload> & { eventType: 'promotion.applied' })
  | (DomainEvent<PromotionReturnedPayload> & { eventType: 'promotion.returned' })
  | (DomainEvent<PosTerminalLifecyclePayload> & { eventType: 'pos.terminal.created' })
  | (DomainEvent<PosTerminalLifecyclePayload> & { eventType: 'pos.terminal.activated' })
  | (DomainEvent<PosTerminalLifecyclePayload> & { eventType: 'pos.terminal.suspended' })
  | (DomainEvent<PosEmployeeAssignmentPayload> & { eventType: 'pos.employee.assigned' })
  | (DomainEvent<PosEmployeeAssignmentPayload> & { eventType: 'pos.employee.unassigned' })
  | (DomainEvent<PosDeviceRegisteredPayload> & { eventType: 'pos.device.registered' })
  | (DomainEvent<PosSessionLifecyclePayload> & { eventType: 'pos.session.opened' })
  | (DomainEvent<PosSessionLifecyclePayload> & { eventType: 'pos.session.closed' })
  | (DomainEvent<PosRegisterLifecyclePayload> & { eventType: 'pos.register.opened' })
  | (DomainEvent<PosRegisterLifecyclePayload> & { eventType: 'pos.register.closed' })
  | (DomainEvent<PosRegisterVariancePayload> & { eventType: 'pos.register.variance_detected' })
  | (DomainEvent<PosCheckoutCompletedPayload> & { eventType: 'pos.checkout.completed' })
  | (DomainEvent<PosPaymentCompletedPayload> & { eventType: 'pos.payment.completed' })
  | (DomainEvent<PosReturnLifecyclePayload> & { eventType: 'pos.return.created' })
  | (DomainEvent<PosReturnLifecyclePayload> & { eventType: 'pos.return.approved' })
  | (DomainEvent<PosApprovalLifecyclePayload> & { eventType: 'pos.approval.requested' })
  | (DomainEvent<PosApprovalLifecyclePayload> & { eventType: 'pos.approval.completed' })
  | (DomainEvent<PosCartSuspendedPayload> & { eventType: 'pos.cart.suspended' })
  | (DomainEvent<PosOfflineSyncFailedPayload> & { eventType: 'pos.offline.sync_failed' })
  | (DomainEvent<SalesChannelLifecyclePayload> & { eventType: 'sales_channel.created' })
  | (DomainEvent<SalesChannelLifecyclePayload> & { eventType: 'sales_channel.updated' })
  | (DomainEvent<SalesChannelLifecyclePayload> & { eventType: 'sales_channel.activated' })
  | (DomainEvent<SalesChannelLifecyclePayload> & { eventType: 'sales_channel.deactivated' })
  | (DomainEvent<SalesChannelLifecyclePayload> & { eventType: 'sales_channel.suspended' })
  | (DomainEvent<SalesChannelListingLifecyclePayload> & { eventType: 'sales_channel.listing.published' })
  | (DomainEvent<SalesChannelListingLifecyclePayload> & { eventType: 'sales_channel.listing.unpublished' })
  | (DomainEvent<SalesChannelBulkListingPayload> & { eventType: 'sales_channel.listing.bulk_published' })
  | (DomainEvent<SalesChannelIntegrationSyncPayload> & { eventType: 'sales_channel.integration.synced' })
  | (DomainEvent<SalesChannelApprovalPayload> & { eventType: 'sales_channel.approval.requested' })
  | (DomainEvent<SalesChannelApprovalPayload> & { eventType: 'sales_channel.approval.decided' })
  | (DomainEvent<OrderReadyForShipmentPayload> & { eventType: 'sales_channel.order.ready_for_shipment' })
  | (DomainEvent<SalesOrderEventPayload> & { eventType: 'sales.order.created' })
  | (DomainEvent<SalesOrderEventPayload> & { eventType: 'sales.order.confirmed' })
  | (DomainEvent<SalesOrderEventPayload> & { eventType: 'sales.order.cancelled' })
  | (DomainEvent<SalesOrderEventPayload> & { eventType: 'sales.order.approved' })
  | (DomainEvent<SalesFulfillmentDispatchedPayload> & { eventType: 'sales.fulfillment.dispatched' })
  | (DomainEvent<SalesInvoiceEventPayload> & { eventType: 'sales.invoice.issued' })
  | (DomainEvent<SalesInvoiceEventPayload> & { eventType: 'sales.invoice.voided' })
  | (DomainEvent<SalesPaymentAllocatedPayload> & { eventType: 'sales.payment.allocated' })
  | (DomainEvent<SalesCreditLimitExceededPayload> & { eventType: 'sales.credit.limit_exceeded' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.requested' })
  | (DomainEvent<RefundApprovalRequiredPayload> & { eventType: 'refund.approval_required' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.approved' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.rejected' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.items_received' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.inspected' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.inventory_processed' })
  | (DomainEvent<RefundPaymentEventPayload> & { eventType: 'refund.payment_requested' })
  | (DomainEvent<RefundPaymentEventPayload> & { eventType: 'refund.payment_succeeded' })
  | (DomainEvent<RefundPaymentEventPayload> & { eventType: 'refund.payment_failed' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.completed' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.cancelled' })
  | (DomainEvent<RefundLifecycleEventPayload> & { eventType: 'refund.reversed' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.created' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.updated' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.approved' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.rejected' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.blocked' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.unblocked' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.group_changed' })
  | (DomainEvent<CustomerDomainEventPayload> & { eventType: 'customer.address_added' })
  | (DomainEvent<CustomerCreditEventPayload> & { eventType: 'customer.credit_limit_changed' })
  | (DomainEvent<CustomerCreditEventPayload> & { eventType: 'customer.credit_hold' })
  | (DomainEvent<CustomerCreditEventPayload> & { eventType: 'customer.credit_released' })
  | (DomainEvent<CustomerDuplicateEventPayload> & { eventType: 'customer.duplicate_detected' })
  | (DomainEvent<CustomerMergedEventPayload> & { eventType: 'customer.merged' })

export interface PosTerminalLifecyclePayload {
  companyId: string
  branchId: string
  storeId: string
  terminalId: string
  code: string
  status: string
  actorEmployeeId?: string
}

export interface PosEmployeeAssignmentPayload {
  companyId: string
  terminalId: string
  employeeId: string
  assignmentId: string
  actorEmployeeId?: string
}

export interface PosDeviceRegisteredPayload {
  companyId: string
  branchId: string
  deviceId: string
  terminalId?: string
  deviceType: string
  code: string
}

export interface PosSessionLifecyclePayload {
  companyId: string
  branchId: string
  terminalId: string
  posSessionId: string
  registerSessionId?: string
  employeeId: string
  sessionNumber: string
  status: string
}

export interface PosRegisterLifecyclePayload {
  companyId: string
  branchId: string
  storeId: string
  registerId: string
  registerSessionId: string
  terminalId?: string
  employeeId: string
  openingFloat?: number
  actualCash?: number
  expectedCash?: number
}

export interface PosRegisterVariancePayload {
  companyId: string
  branchId: string
  registerId: string
  registerSessionId: string
  expectedCash: number
  actualCash: number
  varianceAmount: number
  toleranceAmount: number
  closedByEmployeeId: string
}

export interface PosCheckoutCompletedPayload {
  companyId: string
  branchId: string
  storeId: string
  terminalId: string
  posSessionId: string
  registerSessionId?: string
  salesInvoiceId: string
  invoiceNumber: string
  grandTotal: number
  cashierEmployeeId: string
  customerId?: string
}

export interface PosPaymentCompletedPayload {
  companyId: string
  terminalId: string
  posSessionId: string
  salesInvoiceId: string
  paymentMethods: string[]
  totalPaid: number
  changeDue: number
}

export interface PosReturnLifecyclePayload {
  companyId: string
  branchId: string
  terminalId: string
  posSessionId: string
  salesReturnId: string
  originalInvoiceId: string
  refundAmount: number
  actorEmployeeId: string
}

export interface PosCartSuspendedPayload {
  companyId: string
  posTerminalId: string
  cartId: string
  cartReference: string
  createdByEmployeeId: string
}

export interface PosApprovalLifecyclePayload {
  companyId: string
  terminalId: string
  approvalId: string
  operationType: string
  status: string
  requestedByEmployeeId: string
  approvedByEmployeeId?: string
  reasonCode: string
}

export interface PosOfflineSyncFailedPayload {
  companyId: string
  terminalId: string
  offlineOperationId: string
  clientOperationId: string
  operationType: string
  conflictReason: string
}

export interface SalesChannelLifecyclePayload {
  companyId: string
  salesChannelId: string
  salesChannelCode: string
  channelTypeCode: string
  status: string
  actorEmployeeId: string
}

export interface SalesChannelListingLifecyclePayload {
  companyId: string
  salesChannelId: string
  listingId: string
  productId: string
  productVariantId: string | null
  listingStatus: string
  actorEmployeeId: string
}

export interface SalesChannelBulkListingPayload {
  companyId: string
  salesChannelId: string
  targetStatus: string
  requestedCount: number
  succeededCount: number
  failedCount: number
  actorEmployeeId: string
}

export interface SalesChannelIntegrationSyncPayload {
  companyId: string
  salesChannelId: string
  integrationId: string
  provider: string
  jobType: string
  status: string
  itemsProcessed: number
  itemsSucceeded: number
  itemsFailed: number
}

export interface SalesChannelApprovalPayload {
  companyId: string
  salesChannelId: string
  approvalRequestId: string
  operationType: string
  status: string
  requestedByEmployeeId: string
  approvedByEmployeeId?: string | null
}

/**
 * Strictly non-PII outbox payload emitted when a channel order reaches
 * the configured `shipment_trigger_stage`. Zero raw customer names, emails,
 * phones, street addresses, or integration credentials.
 */
export interface OrderReadyForShipmentPayload {
  companyId: string
  salesOrderId: string
  orderNumber: string
  salesChannelId: string
  salesChannelCode: string
  branchId: string
  warehouseId: string | null
  shippingAddressId: string | null
  deliveryMethodCode: string | null
  triggeredStage: string
  triggeredAt: string
}

// ============================================================================
// Feature 016-sales-management Domain Event Payloads
// ============================================================================

export interface SalesOrderEventPayload {
  companyId: string
  branchId: string
  salesOrderId: string
  orderNumber: string
  customerId: string
  status: string
  grandTotal: string
  actorEmployeeId: string
  reason?: string | null
}

export interface SalesFulfillmentDispatchedPayload {
  companyId: string
  branchId: string
  warehouseId: string
  salesOrderId: string
  fulfillmentId: string
  fulfillmentNumber: string
  inventoryTransactionId: string
  actorEmployeeId: string
}

export interface SalesInvoiceEventPayload {
  companyId: string
  branchId: string
  salesInvoiceId: string
  invoiceNumber: string
  salesOrderId?: string | null
  customerId?: string | null
  status: string
  grandTotal: string
  actorEmployeeId: string
}

export interface SalesPaymentAllocatedPayload {
  companyId: string
  paymentTransactionId: string
  salesInvoiceId: string
  allocatedAmount: string
  newBalanceAmount: string
  paymentStatus: string
  actorEmployeeId: string
}

export interface SalesCreditLimitExceededPayload {
  companyId: string
  customerId: string
  salesOrderId?: string | null
  creditLimit: string
  currentExposure: string
  requestedAmount: string
  actorEmployeeId: string
}

export interface RefundLifecycleEventPayload {
  companyId: string
  branchId: string
  refundId: string
  refundNumber: string
  refundType: string
  refundSource: string
  status: string
  paymentStatus: string
  inventoryStatus: string
  totalAmount: string
  currencyId: number
  actorEmployeeId: string
  reason?: string | null
}

export interface RefundApprovalRequiredPayload extends RefundLifecycleEventPayload {
  approvalLevel: number
  requestedBy: string
  policyRuleId?: string | null
}

export interface RefundPaymentEventPayload {
  companyId: string
  branchId: string
  refundId: string
  refundNumber: string
  refundPaymentId: string
  paymentMethod: string
  amount: string
  currencyId: number
  status: string
  attemptNumber?: number
  providerReference?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  actorEmployeeId: string
}


// ============================================================================
// Feature 018-customer-management Domain Event Payloads (PII-minimized)
// ============================================================================

export interface CustomerDomainEventPayload {
  companyId: string
  customerId: string
  customerCode: string
  customerType: 'INDIVIDUAL' | 'BUSINESS'
  status: string
  approvalStatus?: string
  previousGroupId?: string | null
  newGroupId?: string | null
  addressId?: string | null
  actorEmployeeId?: string | null
  reason?: string | null
}

export interface CustomerCreditEventPayload {
  companyId: string
  customerId: string
  customerCode: string
  previousLimit?: string
  newLimit?: string
  isCreditHold?: boolean
  actorEmployeeId?: string | null
  reason?: string | null
}

export interface CustomerDuplicateEventPayload {
  companyId: string
  customerId?: string | null
  matchedCustomerIds: string[]
  matchedFields: string[]
  overridden: boolean
  actorEmployeeId?: string | null
  reason?: string | null
}

export interface CustomerMergedEventPayload {
  companyId: string
  sourceCustomerId: string
  masterCustomerId: string
  mergeHistoryId: string
  actorEmployeeId: string
  reason: string
}

/**
 * Domain Types, Enums, and DTO Interfaces for Sales Management Module
 * Feature: 016-sales-management
 */

export type SalesOrderStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'COMPLETED'
  | 'CANCELLED';

export type SalesOrderApprovalStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

export type SalesPaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED';

export type SalesFulfillmentRollupStatus =
  | 'UNFULFILLED'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'CANCELLED';

export type FulfillmentStatus =
  | 'PENDING'
  | 'PICKING'
  | 'PACKED'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED';

export type InvoiceIssuancePolicy =
  | 'ON_ORDER_CONFIRMATION'
  | 'ON_PAYMENT_CONFIRMATION'
  | 'ON_GOODS_DISPATCH'
  | 'ON_DELIVERY'
  | 'MANUAL';

export type StockReservationPolicy =
  | 'ON_ORDER_CREATE'
  | 'ON_ORDER_CONFIRMATION'
  | 'ON_PAYMENT'
  | 'MANUAL';

export type InsufficientStockPolicy =
  | 'REJECT_ORDER'
  | 'ACCEPT_AVAILABLE_ONLY'
  | 'BACKORDER_REMAINDER'
  | 'ALLOW_SPLIT_WAREHOUSES';

export type PaymentEnforcementPolicy =
  | 'FULL_PREPAYMENT'
  | 'PARTIAL_DEPOSIT'
  | 'PAYMENT_BEFORE_DISPATCH'
  | 'DEFERRED_CREDIT'
  | 'CASH_ON_DELIVERY';

export type ApprovalType =
  | 'DISCOUNT_OVERRIDE'
  | 'PRICE_OVERRIDE'
  | 'CREDIT_LIMIT_OVERRIDE'
  | 'ORDER_CANCELLATION'
  | 'WAREHOUSE_OVERRIDE'
  | 'TAX_EXEMPTION';

export type CreditHoldType =
  | 'LIMIT_EXCEEDED'
  | 'OVERDUE_INVOICES'
  | 'MANUAL_FREEZE'
  | 'FRAUD_SUSPICION';

export interface ResolvedSalesPolicy {
  policyName: string;
  invoiceIssuancePolicy: InvoiceIssuancePolicy;
  stockReservationPolicy: StockReservationPolicy;
  insufficientStockPolicy: InsufficientStockPolicy;
  paymentEnforcementPolicy: PaymentEnforcementPolicy;
  minimumDepositPercent: string;
  reservationExpiryMinutes: number;
  allowBackorders: boolean;
  allowSplitFulfillment: boolean;
  requiresManagerApprovalForDiscount: boolean;
  maxUnapprovedDiscountPercent: string;
  source: 'CHANNEL_AND_TYPE' | 'CHANNEL' | 'SALES_TYPE' | 'COMPANY_DEFAULT' | 'SYSTEM_FALLBACK';
}

export interface SalesOrderSummaryDto {
  id: string;
  orderNumber: string;
  orderDate: string;
  deliveryDate?: string | null;
  status: SalesOrderStatus;
  approvalStatus: SalesOrderApprovalStatus;
  paymentStatus: SalesPaymentStatus;
  fulfillmentStatus: SalesFulfillmentRollupStatus;
  isCreditHold: boolean;
  creditHoldReason?: string | null;
  customer: {
    id: string;
    name: string;
    code: string;
  };
  branch: {
    id: string;
    name: string;
  };
  salesChannel?: {
    id: string;
    code: string;
    name: string;
  } | null;
  salesType?: {
    id: string;
    code: string;
    name: string;
  } | null;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
  linesCount: number;
  createdAt: string;
}

export interface FulfillmentSummaryDto {
  id: string;
  fulfillmentNumber: string;
  salesOrderId: string;
  salesOrderNumber: string;
  warehouse: {
    id: string;
    code: string;
    name: string;
  };
  status: FulfillmentStatus;
  inventoryTransactionId?: string | null;
  carrierCode?: string | null;
  trackingNumber?: string | null;
  linesCount: number;
  dispatchedAt?: string | null;
  createdAt: string;
}

export interface SalesInvoiceSummaryDto {
  id: string;
  invoiceNumber: string;
  salesOrderId?: string | null;
  salesOrderNumber?: string | null;
  customer: {
    id: string;
    name: string;
    code: string;
  };
  invoiceDate: string;
  dueDate: string;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED' | 'REVERSED';
  paymentStatus: SalesPaymentStatus;
  subtotal: string;
  discountAmount: string;
  taxTotal: string;
  grandTotal: string;
  paidAmount: string;
  balanceAmount: string;
  issuedAt?: string | null;
  createdAt: string;
}

export interface CustomerCreditStatusDto {
  customerId: string;
  customerName: string;
  creditLimit: string;
  totalOpenInvoicesBalance: string;
  totalCommittedUninvoicedOrders: string;
  totalCreditExposure: string;
  availableCredit: string;
  isCreditHold: boolean;
  creditHoldReason?: string | null;
  overdueDays: number;
  paymentTermsDays: number;
}

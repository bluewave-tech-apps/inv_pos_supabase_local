/**
 * Enterprise Transactions Management Domain Types, Enums & DTOs
 * Feature: 010-transactions-management (T002)
 * @module modules/transactions/types/transactions.types
 */

export type TransactionCategory =
  | 'SALES'
  | 'PURCHASING'
  | 'INVENTORY'
  | 'FINANCIAL'
  | 'RETURN'
  | 'TRANSFER';

export type TransactionDirection = 'IN' | 'OUT' | 'NONE';

export type FinancialImpact = 'DEBIT' | 'CREDIT' | 'NONE';

export type PosSessionStatus = 'OPEN' | 'CLOSED' | 'RECONCILED';

export type CashMovementType =
  | 'OPENING_FLOAT'
  | 'CASH_SALE'
  | 'CASH_REFUND'
  | 'CASH_IN'
  | 'CASH_OUT';

export type SalesOrderStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'CANCELLED';

export type SalesInvoiceStatus = 'DRAFT' | 'POSTED' | 'CANCELLED' | 'REVERSED';

export type InvoicePaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'REFUNDED';

export type SalesReturnStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'POSTED'
  | 'REJECTED';

export type ReturnProductCondition =
  | 'GOOD'
  | 'DAMAGED'
  | 'DEFECTIVE'
  | 'QUARANTINE'
  | 'EXPIRED'
  | 'MISSING_PARTS';

export type ReturnDisposition =
  | 'RESTOCK_SELLABLE'
  | 'RESTOCK_DAMAGED'
  | 'MOVE_TO_QUARANTINE'
  | 'RETURN_TO_SUPPLIER'
  | 'WRITE_OFF_PENDING'
  | 'SCRAP_AFTER_APPROVAL';

export type PurchaseReturnStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'POSTED'
  | 'CANCELLED';

export type PaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'MOBILE_WALLET'
  | 'STORE_CREDIT'
  | 'OTHER';

export type PaymentTransactionType =
  | 'CUSTOMER_PAYMENT'
  | 'SUPPLIER_PAYMENT'
  | 'CUSTOMER_REFUND'
  | 'SUPPLIER_REFUND';

export type PaymentTransactionStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REVERSED';

export type DocumentLayoutFormat =
  | 'A4'
  | 'A5'
  | 'THERMAL_80MM'
  | 'THERMAL_58MM';

export type PrintType = 'ORIGINAL' | 'REPRINT';

export type CustomerCreditStatus = 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED';

export interface TransactionTypeDTO {
  id: number;
  companyId: string;
  code: string;
  name: string;
  category: TransactionCategory;
  sourceModule: string;
  inventoryImpact: TransactionDirection;
  financialImpact: FinancialImpact;
  requiresApproval: boolean;
  approvalThreshold: string | null;
  supportsReversal: boolean;
  isActive: boolean;
}

export interface DocumentLineageNode {
  stage: string;
  documentType: string;
  documentId: string;
  documentNumber: string;
  date: string;
  amount?: string;
  status: string;
}

export interface TransactionInventoryMovementDTO {
  lineId: string;
  inventoryItemId: string;
  itemSku: string;
  itemName: string;
  quantity: string;
  unit: string;
  direction: 'IN' | 'OUT';
  warehouseName: string;
  stockStatus?: string;
}

export interface TransactionFinancialMovementDTO {
  paymentId: string;
  paymentNumber: string;
  method: string;
  amount: string;
  currency: string;
  status: string;
}

export interface TransactionDetailResponse {
  id: string;
  transactionNumber: string;
  transactionType: string;
  category?: TransactionCategory;
  status: string;
  transactionDate: string;
  branchId: string;
  warehouseId: string;
  sourceDocumentType: string | null;
  sourceDocumentId: string | null;
  idempotencyKey: string | null;
  inventoryTransactionId: string | null;
  totalAmount?: string;
  createdByEmployee: {
    id: string;
    name: string;
  } | null;
  approvedByEmployee: {
    id: string;
    name: string;
  } | null;
  lineage: DocumentLineageNode[];
  inventoryMovements: TransactionInventoryMovementDTO[];
  financialMovements: TransactionFinancialMovementDTO[];
}

export interface UnifiedTransactionListItem {
  id: string;
  documentId: string;
  transactionNumber: string;
  transactionType: string;
  category: TransactionCategory;
  sourceModule: string;
  status: string;
  paymentStatus?: string | null;
  transactionDate: string;
  branchId: string;
  branchName?: string;
  warehouseId?: string | null;
  warehouseName?: string | null;
  partyName?: string | null;
  totalAmount: string;
  currencyCode: string;
  inventoryTransactionId?: string | null;
  createdByName?: string | null;
}

export interface PaginatedTransactionsResponse {
  items: UnifiedTransactionListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface LineFinancialCalculation {
  quantity: string;
  unitPrice: string;
  grossAmount: string;
  discountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export interface DocumentTotalsCalculation {
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
}

export interface LedgerVsBalanceDiscrepancy {
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName: string;
  stockStatus: string;
  balanceOnHand: string;
  ledgerCalculatedOnHand: string;
  variance: string;
  isMatched: boolean;
}

export interface FinancialPaymentReconciliationItem {
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  grandTotal: string;
  recordedPaidAmount: string;
  allocatedPaymentsSum: string;
  outstandingAmount: string;
  variance: string;
  paymentStatus: InvoicePaymentStatus;
  isMatched: boolean;
}

export interface ReconciliationSummaryReport {
  companyId: string;
  warehouseId?: string;
  executedAt: string;
  inventoryCheck: {
    totalBalancesChecked: number;
    matchedCount: number;
    discrepancyCount: number;
    discrepancies: LedgerVsBalanceDiscrepancy[];
  };
  financialCheck: {
    totalInvoicesChecked: number;
    matchedCount: number;
    discrepancyCount: number;
    discrepancies: FinancialPaymentReconciliationItem[];
  };
}


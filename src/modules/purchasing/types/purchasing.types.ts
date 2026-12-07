/**
 * Purchasing Domain Types, Enums, Interfaces, and DTOs
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/types/purchasing.types
 */

import type {
  PurchaseOrderStatus,
  DiscountType,
  PurchaseOrderLineDTO,
  PurchaseOrderApprovalDTO,
  PurchaseOrderDTO,
  PurchaseOrderFilter,
  CreatePurchaseOrderRequest,
  UpdatePurchaseOrderRequest,
  UpdateDraftPurchaseOrderRequest,
  SubmitPurchaseOrderRequest,
  ApprovePurchaseOrderRequest,
  RejectPurchaseOrderRequest,
  ReturnPurchaseOrderRequest,
  RevisePurchaseOrderRequest,
  ClosePurchaseOrderRequest,
} from '../../../../specs/008-purchase-order-receiving/contracts/purchase-orders-api.contract';

import type {
  PurchaseReceiptStatus,
  TrackingItemInput,
  PurchaseReceiptLineInput,
  CreatePurchaseReceiptRequest,
  PostPurchaseReceiptRequest,
  PostPurchaseReceiptResultDTO,
  PurchaseReceiptFilter,
  PurchaseReceiptLineDTO,
  PurchaseReceiptDTO,
} from '../../../../specs/008-purchase-order-receiving/contracts/purchase-receiving-api.contract';

import type {
  QualityInspectionStatus,
  RecordLineInspectionRequest,
  PurchaseReceiptInspectionDTO,
} from '../../../../specs/008-purchase-order-receiving/contracts/quality-inspection-api.contract';

import type {
  ReversalLineInput,
  CreateReceiptReversalRequest,
  PostReceiptReversalResultDTO,
  PurchaseReceiptReversalLineDTO,
  PurchaseReceiptReversalDTO,
} from '../../../../specs/008-purchase-order-receiving/contracts/receipt-reversals-api.contract';

import type {
  PurchasingDashboardKPIsDTO,
  SupplierPerformanceFilter,
  SupplierPerformanceDTO,
  PriceVarianceFilter,
  PriceVarianceDTO,
} from '../../../../specs/008-purchase-order-receiving/contracts/purchasing-reports-api.contract';

// Re-export contract types
export type {
  PurchaseOrderStatus,
  DiscountType,
  PurchaseOrderLineDTO,
  PurchaseOrderApprovalDTO,
  PurchaseOrderDTO,
  PurchaseOrderFilter,
  CreatePurchaseOrderRequest,
  UpdatePurchaseOrderRequest,
  UpdateDraftPurchaseOrderRequest,
  SubmitPurchaseOrderRequest,
  ApprovePurchaseOrderRequest,
  RejectPurchaseOrderRequest,
  ReturnPurchaseOrderRequest,
  RevisePurchaseOrderRequest,
  ClosePurchaseOrderRequest,
  PurchaseReceiptStatus,
  TrackingItemInput,
  PurchaseReceiptLineInput,
  CreatePurchaseReceiptRequest,
  PostPurchaseReceiptRequest,
  PostPurchaseReceiptResultDTO,
  PurchaseReceiptFilter,
  PurchaseReceiptLineDTO,
  PurchaseReceiptDTO,
  QualityInspectionStatus,
  RecordLineInspectionRequest,
  PurchaseReceiptInspectionDTO,
  ReversalLineInput,
  CreateReceiptReversalRequest,
  PostReceiptReversalResultDTO,
  PurchaseReceiptReversalLineDTO,
  PurchaseReceiptReversalDTO,
  PurchasingDashboardKPIsDTO,
  SupplierPerformanceFilter,
  SupplierPerformanceDTO,
  PriceVarianceFilter,
  PriceVarianceDTO,
};

export type OverReceivingPolicy = 'STRICT_PROHIBIT' | 'ALLOW_WITHIN_TOLERANCE';

export interface PurchasingSettingsDTO {
  id: string;
  companyId: string;
  poNumberPrefix: string;
  receiptNumberPrefix: string;
  reversalNumberPrefix: string;
  allowPartialReceiving: boolean;
  overReceivingPolicy: OverReceivingPolicy;
  overReceivingTolerancePercent: string;
  requireReceiptApproval: boolean;
  defaultPaymentTerms?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierDTO {
  id: string;
  companyId: string;
  code: string;
  name: string;
  legalName?: string | null;
  taxNumber?: string | null;
  commercialRegister?: string | null;
  currencyId?: string | null;
  currencyCode?: string | null;
  paymentTerms?: string | null;
  creditLimit: string;
  rating?: number | null;
  isActive: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierContactDTO {
  id: string;
  supplierId: string;
  name: string;
  title?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  isPrimary: boolean;
  notes?: string | null;
}

export interface SupplierProductPricingDTO {
  id: string;
  supplierId: string;
  productId: string;
  variantId?: string | null;
  uomId: string;
  unitPrice: string;
  currencyId?: string | null;
  minOrderQuantity: string;
  leadTimeDays?: number | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
}

export interface PurchaseOrderLineCalculationResult {
  orderedQuantity: string;
  orderedBaseQuantity: string;
  unitPrice: string;
  conversionFactor: string;
  grossAmount: string;
  discountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export interface PurchaseOrderTotalsCalculationResult {
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;
}

export interface InspectionReconciliationValidation {
  isValid: boolean;
  receivedBaseQuantity: string;
  totalClassified: string;
  difference: string;
  errorMessage?: string;
}


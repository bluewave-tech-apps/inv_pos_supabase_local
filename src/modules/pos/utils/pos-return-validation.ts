import Decimal from 'decimal.js';

export type ReturnCondition =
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

export type RefundMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'MOBILE_WALLET'
  | 'STORE_CREDIT'
  | 'GIFT_CARD'
  | 'OTHER';

export const RETURN_CONDITION_META: Record<
  ReturnCondition,
  { label: string; badgeVariant: 'default' | 'secondary' | 'destructive' }
> = {
  GOOD: { label: 'Good (Sellable)', badgeVariant: 'default' },
  DAMAGED: { label: 'Damaged', badgeVariant: 'destructive' },
  DEFECTIVE: { label: 'Defective', badgeVariant: 'destructive' },
  QUARANTINE: { label: 'Quarantine Inspection', badgeVariant: 'secondary' },
  EXPIRED: { label: 'Expired', badgeVariant: 'destructive' },
  MISSING_PARTS: { label: 'Missing Parts', badgeVariant: 'secondary' },
};

export const RETURN_DISPOSITION_META: Record<
  ReturnDisposition,
  { label: string; description: string }
> = {
  RESTOCK_SELLABLE: {
    label: 'Restock (Sellable)',
    description: 'Return to available sellable inventory',
  },
  RESTOCK_DAMAGED: {
    label: 'Restock (Damaged)',
    description: 'Track separately as damaged stock',
  },
  MOVE_TO_QUARANTINE: {
    label: 'Move to Quarantine',
    description: 'Hold in quarantine for inspection',
  },
  RETURN_TO_SUPPLIER: {
    label: 'Return to Supplier',
    description: 'Stage for supplier RMA / return',
  },
  WRITE_OFF_PENDING: {
    label: 'Write-Off Pending',
    description: 'Hold pending inventory write-off approval',
  },
  SCRAP_AFTER_APPROVAL: {
    label: 'Scrap After Approval',
    description: 'Mark for disposal after approval',
  },
};

export const REFUND_METHOD_META: Record<RefundMethod, { label: string }> = {
  CASH: { label: 'Cash (Register Drawer)' },
  STORE_CREDIT: { label: 'Store Credit' },
  CARD: { label: 'Card Refund' },
  BANK_TRANSFER: { label: 'Bank Transfer' },
  MOBILE_WALLET: { label: 'Mobile Wallet' },
  GIFT_CARD: { label: 'Gift Card' },
  OTHER: { label: 'Other' },
};

export const DEFAULT_DISPOSITION_BY_CONDITION: Record<ReturnCondition, ReturnDisposition> = {
  GOOD: 'RESTOCK_SELLABLE',
  DAMAGED: 'RESTOCK_DAMAGED',
  DEFECTIVE: 'MOVE_TO_QUARANTINE',
  QUARANTINE: 'MOVE_TO_QUARANTINE',
  EXPIRED: 'WRITE_OFF_PENDING',
  MISSING_PARTS: 'RESTOCK_DAMAGED',
};

const ALL_NON_SELLABLE_DISPOSITIONS: ReturnDisposition[] = [
  'RESTOCK_DAMAGED',
  'MOVE_TO_QUARANTINE',
  'WRITE_OFF_PENDING',
  'RETURN_TO_SUPPLIER',
];

/**
 * Mirrors ReturnInspectionService.validateConditionDisposition:
 * non-GOOD items can never be routed to RESTOCK_SELLABLE.
 */
export function getAllowedDispositionsForCondition(
  condition: ReturnCondition
): ReturnDisposition[] {
  if (condition === 'GOOD') {
    return ['RESTOCK_SELLABLE', ...ALL_NON_SELLABLE_DISPOSITIONS];
  }
  return [...ALL_NON_SELLABLE_DISPOSITIONS];
}

export function formatCleanQuantity(value: string | number | Decimal): string {
  try {
    const dec = value instanceof Decimal ? value : new Decimal(value);
    if (!dec.isFinite()) return '0';
    return dec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString();
  } catch {
    return '0';
  }
}

export interface QuantityValidationResult {
  valid: boolean;
  error: string | null;
  decimalValue: Decimal | null;
}

function parseQuantityCore(rawValue: string): {
  error: string | null;
  decimalValue: Decimal | null;
} {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { error: 'Enter a return quantity', decimalValue: null };
  }
  if (trimmed.startsWith('-')) {
    return { error: 'Negative values are not allowed', decimalValue: null };
  }
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return { error: 'Enter a valid numeric quantity', decimalValue: null };
  }
  const parts = trimmed.split('.');
  if (parts[1] && parts[1].length > 4) {
    return { error: 'Maximum 4 decimal places allowed', decimalValue: null };
  }

  let dec: Decimal;
  try {
    dec = new Decimal(trimmed);
  } catch {
    return { error: 'Enter a valid numeric quantity', decimalValue: null };
  }

  if (!dec.isFinite()) {
    return { error: 'Enter a valid numeric quantity', decimalValue: null };
  }
  if (dec.lessThan(0)) {
    return { error: 'Negative values are not allowed', decimalValue: null };
  }
  if (dec.lessThanOrEqualTo(0)) {
    return { error: 'Quantity must be greater than 0', decimalValue: null };
  }

  return { error: null, decimalValue: dec };
}

export function validateReturnQuantity(
  rawValue: string,
  maxReturnable: string | number
): QuantityValidationResult {
  let maxDec: Decimal;
  try {
    maxDec = new Decimal(maxReturnable);
  } catch {
    return { valid: false, error: 'No remaining returnable quantity', decimalValue: null };
  }

  if (!maxDec.isFinite() || maxDec.lessThanOrEqualTo(0)) {
    return { valid: false, error: 'No remaining returnable quantity', decimalValue: null };
  }

  const parsed = parseQuantityCore(rawValue);
  if (parsed.error || !parsed.decimalValue) {
    return { valid: false, error: parsed.error, decimalValue: null };
  }

  if (parsed.decimalValue.greaterThan(maxDec)) {
    return {
      valid: false,
      error: `Cannot exceed returnable qty (${formatCleanQuantity(maxDec)})`,
      decimalValue: null,
    };
  }

  return { valid: true, error: null, decimalValue: parsed.decimalValue };
}

export function validateExchangeQuantity(
  rawValue: string,
  maxAvailable?: string | number | null
): QuantityValidationResult {
  const parsed = parseQuantityCore(rawValue);
  if (parsed.error || !parsed.decimalValue) {
    return { valid: false, error: parsed.error, decimalValue: null };
  }

  if (maxAvailable !== undefined && maxAvailable !== null && String(maxAvailable).trim() !== '') {
    let maxDec: Decimal;
    try {
      maxDec = new Decimal(maxAvailable);
    } catch {
      maxDec = new Decimal(0);
    }
    if (maxDec.isFinite()) {
      if (maxDec.lessThanOrEqualTo(0)) {
        return { valid: false, error: 'Out of stock', decimalValue: null };
      }
      if (parsed.decimalValue.greaterThan(maxDec)) {
        return {
          valid: false,
          error: `Cannot exceed available stock (${formatCleanQuantity(maxDec)})`,
          decimalValue: null,
        };
      }
    }
  }

  return { valid: true, error: null, decimalValue: parsed.decimalValue };
}

export interface ReturnLineCreditInput {
  salesInvoiceLineId: string;
  soldQuantity: string | number;
  remainingQuantity: string | number;
  lineTotal: string | number;
}

export interface ReturnLineSelectionInput {
  selected: boolean;
  quantityReturned: string;
}

export interface ReturnCreditSummary {
  estimatedReturnCredit: number;
  lineCredits: Record<string, number>;
  lineErrors: Record<string, string | null>;
  selectedCount: number;
  hasInvalidLines: boolean;
}

export function calculateReturnCreditSummary(
  lines: ReturnLineCreditInput[],
  lineStates: Record<string, ReturnLineSelectionInput | undefined>
): ReturnCreditSummary {
  let total = new Decimal(0);
  const lineCredits: Record<string, number> = {};
  const lineErrors: Record<string, string | null> = {};
  let selectedCount = 0;
  let hasInvalidLines = false;

  for (const line of lines) {
    const st = lineStates[line.salesInvoiceLineId];
    if (!st?.selected) {
      lineCredits[line.salesInvoiceLineId] = 0;
      lineErrors[line.salesInvoiceLineId] = null;
      continue;
    }

    selectedCount += 1;
    const validation = validateReturnQuantity(st.quantityReturned, line.remainingQuantity);
    if (!validation.valid || !validation.decimalValue) {
      hasInvalidLines = true;
      lineCredits[line.salesInvoiceLineId] = 0;
      lineErrors[line.salesInvoiceLineId] = validation.error;
      continue;
    }

    lineErrors[line.salesInvoiceLineId] = null;
    const sold = new Decimal(line.soldQuantity || 0);
    if (sold.greaterThan(0)) {
      const credit = new Decimal(line.lineTotal || 0).mul(validation.decimalValue).div(sold);
      lineCredits[line.salesInvoiceLineId] = Number(credit.toFixed(2));
      total = total.plus(credit);
    } else {
      lineCredits[line.salesInvoiceLineId] = 0;
    }
  }

  return {
    estimatedReturnCredit: Number(total.toFixed(2)),
    lineCredits,
    lineErrors,
    selectedCount,
    hasInvalidLines,
  };
}

export interface ReturnPolicyWarnings {
  invoiceAgeDays: number;
  isWindowExpired: boolean;
  exceedsUnapprovedCap: boolean;
  exceedsCashierMax: boolean;
  requiresApproval: boolean;
  isWalkInCustomer: boolean;
}

export function evaluateReturnPolicyWarnings(params: {
  invoiceDate: string | Date;
  returnWindowDays: number;
  estimatedReturnCredit: number;
  maxRefundWithoutApproval: number;
  maxCashierRefundAmount: number;
  hasCustomer: boolean;
  nowMs?: number;
}): ReturnPolicyWarnings {
  const now = params.nowMs ?? Date.now();
  const invTime = new Date(params.invoiceDate).getTime();
  const rawAgeDays = Number.isFinite(invTime) ? Math.max(0, (now - invTime) / (1000 * 60 * 60 * 24)) : 0;
  const invoiceAgeDays = Math.floor(rawAgeDays);

  const isWindowExpired =
    params.returnWindowDays >= 0 && rawAgeDays > params.returnWindowDays;
  const exceedsUnapprovedCap =
    params.estimatedReturnCredit > params.maxRefundWithoutApproval;
  const exceedsCashierMax =
    params.estimatedReturnCredit > params.maxCashierRefundAmount;

  return {
    invoiceAgeDays,
    isWindowExpired,
    exceedsUnapprovedCap,
    exceedsCashierMax,
    requiresApproval: isWindowExpired || exceedsUnapprovedCap || exceedsCashierMax,
    isWalkInCustomer: !params.hasCustomer,
  };
}

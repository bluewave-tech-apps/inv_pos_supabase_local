import type { TFunction } from 'i18next'

export type SalesEnumGroup =
  | 'orderStatus'
  | 'approvalStatus'
  | 'approvalType'
  | 'paymentStatus'
  | 'fulfillmentRollupStatus'
  | 'fulfillmentStatus'
  | 'invoiceStatus'
  | 'paymentMethod'
  | 'creditHoldType'
  | 'returnStatus'
  | 'salesChannelCode'
  | 'channelStatus'
  | 'resolutionSource'
  | 'priceAuditEventType'
  | 'overridePolicyScope'
  | 'recalculationPolicy'
  | 'missingPriceBehavior'
  | 'missingMinPriceBehavior'
  | 'minPricePromoInteraction'
  | 'freeItemMinPricePolicy'
  | 'stockAvailability'
  | 'priceSource'

export function translateSalesEnum(
  t: TFunction,
  group: SalesEnumGroup,
  value?: string | null,
): string {
  if (!value) return '—'
  return t(`enums.${group}.${value}`, {
    ns: 'sales',
    defaultValue: value,
  })
}

const VALIDATION_ERROR_MAP: Record<string, string> = {
  'Product is required': 'validation.productRequired',
  'Fulfillment warehouse is required': 'validation.warehouseRequired',
  'Quantity must be greater than 0': 'validation.quantityPositive',
  'Quantity must be positive': 'validation.quantityPositive',
  'Unit price cannot be negative': 'validation.priceNonNegative',
  'Price cannot be negative': 'validation.priceNonNegative',
  'Discount % must be between 0 and 100': 'validation.discountRange',
  'Tax % must be between 0 and 100': 'validation.taxRange',
  'Customer is required': 'validation.customerRequired',
  'Order date is required': 'validation.orderDateRequired',
  'Notes cannot exceed 2000 characters': 'validation.notesMaxLength',
  'At least one order line is required': 'validation.minOneLine',
  'Order must contain at least one line': 'validation.minOneLine',
  'Expected delivery date cannot be earlier than order date':
    'validation.deliveryBeforeOrderDate',
  'Select a sales order to invoice.': 'validation.selectSalesOrder',
  'Specify at least one line with quantity > 0.': 'validation.minOnePositiveLine',
  'Specify at least one positive invoice allocation amount.':
    'validation.minOnePositiveAllocation',
}

export function translateSalesValidationError(
  t: TFunction,
  message?: string | null,
): string | undefined {
  if (!message) return undefined
  const key = VALIDATION_ERROR_MAP[message]
  if (!key) return message
  return t(key, {
    ns: 'sales',
    defaultValue: message,
  })
}

export function getLocalizedSalesEntityName(
  entity?: { name?: string | null; nameAr?: string | null } | null,
  language?: string,
): string {
  if (!entity) return '—'
  const isAr = language?.toLowerCase().startsWith('ar')
  if (isAr && entity.nameAr && entity.nameAr.trim().length > 0) {
    return entity.nameAr
  }
  return entity.name || entity.nameAr || '—'
}

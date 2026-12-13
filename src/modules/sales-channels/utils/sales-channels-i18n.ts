import type { TFunction } from 'i18next'

export type SalesChannelEnumGroup =
  | 'statuses'
  | 'audit.actions'
  | 'audit.entities'
  | 'orderStatuses'
  | 'paymentMethods'
  | 'priceListTypes'
  | 'resolutionSources'
  | 'resolutionStatuses'
  | 'providers'

export function translateChannelEnum(
  t: TFunction,
  group: SalesChannelEnumGroup,
  value?: string | null,
): string {
  if (!value) return '—'
  return t(`${group}.${value}`, {
    ns: 'sales-channels',
    defaultValue: value,
  })
}

const CHANNEL_VALIDATION_ERROR_MAP: Record<string, string> = {
  'Channel type code must be uppercase alphanumeric with _ or -':
    'validation.channelTypeCodePattern',
  'Channel code must be uppercase alphanumeric with _ or -':
    'validation.channelCodePattern',
  'allowGuestCheckout and requireCustomer cannot both be true':
    'validation.allowGuestAndRequireCustomer',
  'minimumOrderAmount must be less than or equal to maximumOrderAmount':
    'validation.minMaxOrderAmount',
  'Payment method code must be uppercase alphanumeric with _ or -':
    'validation.paymentMethodCodePattern',
  'effectiveFrom must be earlier than or equal to effectiveTo':
    'validation.effectiveDateRange',
}

export function translateChannelValidationError(
  t: TFunction,
  message?: string | null,
): string | undefined {
  if (!message) return undefined
  const key = CHANNEL_VALIDATION_ERROR_MAP[message]
  if (!key) return message
  return t(key, {
    ns: 'sales-channels',
    defaultValue: message,
  })
}

export function getLocalizedChannelName(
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

import type { TFunction } from 'i18next'

export type FulfillmentEnumGroup =
  | 'statuses'
  | 'shipmentTypes'
  | 'priorities'
  | 'pickingStatuses'
  | 'qualityOutcomes'
  | 'packageTypes'
  | 'exceptionTypes'
  | 'exceptionSeverities'
  | 'exceptionStatuses'
  | 'reviewStatuses'
  | 'fleetbaseStatuses'

function formatFallbackEnum(value?: string | null): string {
  if (!value) return '—'
  return value.replace(/_/g, ' ')
}

/**
 * Translates known fulfillment enum codes and Fleetbase statuses with a safe
 * formatted fallback when an unexpected backend code is encountered.
 */
export function translateFulfillmentEnum(
  t: TFunction<'fulfillment'>,
  group: FulfillmentEnumGroup,
  value?: string | null,
): string {
  if (!value) return '—'
  const normalized =
    group === 'fleetbaseStatuses'
      ? value
          .trim()
          .toLowerCase()
          .replace(/[\s-]+/g, '_')
      : value.trim().toUpperCase()
  return t(`${group}.${normalized}` as never, {
    defaultValue: formatFallbackEnum(value),
  })
}

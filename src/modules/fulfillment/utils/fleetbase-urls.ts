/**
 * Fleetbase Console & Tracking URL Builders
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/utils/fleetbase-urls
 */

export const DEFAULT_FLEETBASE_CONSOLE_URL = 'http://localhost:4200';

/**
 * Resolves the Fleetbase Console base URL from configuration or local default,
 * stripping any trailing slashes.
 */
export function getFleetbaseConsoleUrl(configuredBaseUrl?: string | null): string {
  const trimmed = configuredBaseUrl?.trim();
  const base = trimmed && trimmed.length > 0 ? trimmed : DEFAULT_FLEETBASE_CONSOLE_URL;
  return base.replace(/\/+$/, '');
}

/**
 * Builds the external Fleetbase public tracking URL for an order tracking code:
 * `${consoleBaseUrl}/~/track/${encodeURIComponent(trackingCode)}`
 */
export function buildFleetbaseTrackingUrl(
  trackingCode: string | null | undefined,
  configuredBaseUrl?: string | null
): string | null {
  const normalizedCode = trackingCode?.trim();
  if (!normalizedCode) {
    return null;
  }

  const baseUrl = getFleetbaseConsoleUrl(configuredBaseUrl);
  return `${baseUrl}/~/track/${encodeURIComponent(normalizedCode)}`;
}

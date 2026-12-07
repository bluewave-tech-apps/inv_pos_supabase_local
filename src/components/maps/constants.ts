import type { MapLatLng } from './types';

/** Default viewport center (Cairo, Egypt) */
export const DEFAULT_MAP_CENTER: MapLatLng = {
  lat: 30.0444,
  lng: 31.2357,
};

export const DEFAULT_MAP_ZOOM = 12;
export const PICKED_LOCATION_ZOOM = 16;

/**
 * Resolves the Google Maps JavaScript API key from an explicit override or
 * Vite's client environment variable `VITE_GOOGLE_MAPS_APIKEY`.
 */
export function getGoogleMapsApiKey(override?: string): string {
  const explicit = override?.trim();
  if (explicit) return explicit;
  const envKey =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_GOOGLE_MAPS_APIKEY
      : undefined;
  return envKey?.trim() ?? '';
}

/**
 * Resolves an optional Google Maps Map ID for cloud-styled / AdvancedMarker maps.
 */
export function getGoogleMapsMapId(override?: string): string | undefined {
  const explicit = override?.trim();
  if (explicit) return explicit;
  const envId =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.VITE_GOOGLE_MAPS_MAP_ID
      : undefined;
  return envId?.trim() || undefined;
}

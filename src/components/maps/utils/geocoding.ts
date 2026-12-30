import type { MapLatLng, MapLocationResult, ParsedAddressComponents } from '../types';
import { normalizeLatLng, parseGoogleAddressComponents } from './address-parser';

export interface ReverseGeocodeResult {
  address: ParsedAddressComponents;
  formattedAddress?: string;
  placeId?: string;
}

/**
 * Reverse geocodes a coordinate pair using a Google Maps Geocoder instance.
 */
export async function reverseGeocodeCoords(
  geocoder: google.maps.Geocoder,
  coords: MapLatLng,
): Promise<ReverseGeocodeResult | null> {
  const response = await geocoder.geocode({ location: coords });
  const primary = response?.results?.[0];
  if (!primary) return null;

  const parsed = parseGoogleAddressComponents(
    primary.address_components,
    primary.formatted_address,
  );

  return {
    address: parsed,
    formattedAddress: primary.formatted_address,
    placeId: primary.place_id,
  };
}

/**
 * Forward geocodes a free-text query as a fallback when Places Autocomplete is unavailable
 * or when a user presses Enter directly.
 */
export async function forwardGeocodeQuery(
  geocoder: google.maps.Geocoder,
  query: string,
  countryCode?: string | null,
): Promise<MapLocationResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const request: google.maps.GeocoderRequest = {
    address: trimmed,
  };
  if (countryCode?.trim()) {
    request.componentRestrictions = { country: countryCode.trim().toUpperCase() };
  }

  const response = await geocoder.geocode(request);
  const primary = response?.results?.[0];
  const loc = primary?.geometry?.location;
  if (!primary || !loc) return null;

  const coordinates = normalizeLatLng({ lat: loc.lat(), lng: loc.lng() });
  const address = parseGoogleAddressComponents(
    primary.address_components,
    primary.formatted_address,
  );

  return {
    coordinates,
    placeId: primary.place_id,
    formattedAddress: primary.formatted_address,
    address,
    source: 'search',
  };
}

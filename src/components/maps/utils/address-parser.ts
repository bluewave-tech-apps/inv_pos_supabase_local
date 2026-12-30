import type { MapLatLng, ParsedAddressComponents } from '../types';

export interface RawGoogleAddressComponent {
  long_name?: string;
  short_name?: string;
  longText?: string;
  shortText?: string;
  types?: string[];
}

/**
 * Rounds a coordinate to 7 decimal places to align with Prisma `@db.Decimal(10, 7)`.
 */
export function normalizeCoordinate(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

/**
 * Checks whether lat/lng are finite numbers within valid WGS84 bounds.
 */
export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Normalizes coordinates to 7 decimals.
 */
export function normalizeLatLng(coords: MapLatLng): MapLatLng {
  return {
    lat: normalizeCoordinate(coords.lat),
    lng: normalizeCoordinate(coords.lng),
  };
}

/**
 * Formats coordinates into a readable string.
 */
export function formatCoordinates(coords: MapLatLng, decimals = 6): string {
  return `${coords.lat.toFixed(decimals)}, ${coords.lng.toFixed(decimals)}`;
}

/**
 * Builds a Google Maps deep-link URL for viewing/navigating to coordinates.
 */
export function buildGoogleMapsUrl(coords: MapLatLng, placeId?: string): string {
  const base = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${coords.lat},${coords.lng}`,
  )}`;
  if (placeId) {
    return `${base}&query_place_id=${encodeURIComponent(placeId)}`;
  }
  return base;
}

function getLongText(comp: RawGoogleAddressComponent): string {
  return (comp.longText ?? comp.long_name ?? '').trim();
}

function getShortText(comp: RawGoogleAddressComponent): string {
  return (comp.shortText ?? comp.short_name ?? comp.longText ?? comp.long_name ?? '').trim();
}

function findComponent(
  components: RawGoogleAddressComponent[],
  candidateTypes: string[],
): RawGoogleAddressComponent | undefined {
  for (const type of candidateTypes) {
    const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
    if (found) return found;
  }
  return undefined;
}

/**
 * Parses Google Geocoder (`long_name`/`short_name`) or Places API New (`longText`/`shortText`)
 * address components into structured application address fields.
 */
export function parseGoogleAddressComponents(
  components: RawGoogleAddressComponent[] | undefined | null,
  formattedAddress?: string,
  placeName?: string,
): ParsedAddressComponents {
  const list = Array.isArray(components) ? components : [];

  const countryComp = findComponent(list, ['country']);
  const regionComp = findComponent(list, ['administrative_area_level_1']);
  const cityComp = findComponent(list, [
    'locality',
    'administrative_area_level_2',
    'postal_town',
  ]);
  const districtComp = findComponent(list, [
    'sublocality_level_1',
    'sublocality',
    'neighborhood',
    'administrative_area_level_3',
    'sublocality_level_2',
  ]);
  const streetComp = findComponent(list, ['route']);
  const buildingComp = findComponent(list, ['street_number']);
  const postalComp = findComponent(list, ['postal_code']);
  const poiComp = findComponent(list, [
    'point_of_interest',
    'establishment',
    'premise',
    'subpremise',
  ]);

  const street = streetComp ? getLongText(streetComp) : undefined;
  const buildingNumber = buildingComp ? getLongText(buildingComp) : undefined;
  const trimmedPlaceName = placeName?.trim() || undefined;
  const poiText = poiComp ? getLongText(poiComp) : undefined;

  let landmark = trimmedPlaceName || poiText;
  if (landmark) {
    const lowerLandmark = landmark.toLowerCase();
    const streetWithNum = [buildingNumber, street].filter(Boolean).join(' ').toLowerCase();
    if (
      (street && lowerLandmark === street.toLowerCase()) ||
      (streetWithNum && lowerLandmark === streetWithNum) ||
      (formattedAddress && lowerLandmark === formattedAddress.trim().toLowerCase())
    ) {
      landmark = poiText && poiText.toLowerCase() !== lowerLandmark ? poiText : undefined;
    }
  }

  return {
    formattedAddress: formattedAddress?.trim() || undefined,
    countryCode: countryComp ? getShortText(countryComp).toUpperCase() : undefined,
    countryName: countryComp ? getLongText(countryComp) : undefined,
    regionName: regionComp ? getLongText(regionComp) : undefined,
    cityName: cityComp ? getLongText(cityComp) : undefined,
    district: districtComp ? getLongText(districtComp) : undefined,
    street,
    buildingNumber,
    postalCode: postalComp ? getLongText(postalComp) : undefined,
    landmark,
  };
}

/**
 * Matches a country record by case-insensitive ISO-2 code.
 */
export function matchCountryByIso2<T extends { iso2: string }>(
  countries: T[],
  iso2?: string | null,
): T | undefined {
  const code = iso2?.trim().toUpperCase();
  if (!code) return undefined;
  return countries.find((c) => c.iso2?.trim().toUpperCase() === code);
}

/**
 * Normalizes English & Arabic administrative region names for fuzzy matching.
 */
function normalizeRegionText(value: string): string {
  return (
    value
      .toLowerCase()
      // Strip Arabic diacritics (tashkeel) and tatweel
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      // Normalize Arabic alef variants and teh marbuta
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      // Strip common administrative prefixes/suffixes
      .replace(/\b(governorate|province|state|region|emirate|district|prefecture)\b/gi, '')
      .replace(/(^|\s)(محافظة|إمارة|منطقة|ولاية)(\s|$)/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Best-effort matches a Google administrative region name (e.g. "Cairo Governorate",
 * "محافظة القاهرة") against flattened hierarchy records (e.g. "Cairo" or "Egypt / Cairo").
 */
export function matchRegionByName<T extends { id: string; name: string }>(
  regions: T[],
  regionName?: string | null,
): T | undefined {
  const raw = regionName?.trim();
  if (!raw || regions.length === 0) return undefined;

  const target = normalizeRegionText(raw);
  if (!target) return undefined;

  // 1. Exact normalized match on full name or leaf segment ("Parent / Leaf")
  for (const region of regions) {
    const segments = region.name.split('/').map((s) => normalizeRegionText(s));
    const fullNorm = normalizeRegionText(region.name);
    if (fullNorm === target || segments.some((seg) => seg === target)) {
      return region;
    }
  }

  // 2. Partial inclusion match (e.g. "6th of October" vs "Giza / 6th of October")
  for (const region of regions) {
    const leaf = normalizeRegionText(region.name.split('/').pop() ?? region.name);
    if (!leaf) continue;
    if (leaf.includes(target) || target.includes(leaf)) {
      return region;
    }
  }

  return undefined;
}

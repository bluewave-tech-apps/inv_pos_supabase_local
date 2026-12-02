import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsUrl,
  formatCoordinates,
  isValidLatLng,
  matchCountryByIso2,
  matchRegionByName,
  normalizeCoordinate,
  parseGoogleAddressComponents,
} from '@/components/maps/utils/address-parser';

describe('Google Maps Address Parser & Utilities', () => {
  it('parses Legacy/Geocoder address components (long_name / short_name)', () => {
    const parsed = parseGoogleAddressComponents(
      [
        { long_name: '15', short_name: '15', types: ['street_number'] },
        { long_name: 'El Tahrir Street', short_name: 'El Tahrir St', types: ['route'] },
        { long_name: 'Dokki', short_name: 'Dokki', types: ['sublocality_level_1', 'sublocality'] },
        { long_name: 'Giza', short_name: 'Giza', types: ['locality'] },
        { long_name: 'Giza Governorate', short_name: 'Giza', types: ['administrative_area_level_1'] },
        { long_name: 'Egypt', short_name: 'eg', types: ['country'] },
        { long_name: '12311', short_name: '12311', types: ['postal_code'] },
      ],
      '15 El Tahrir St, Dokki, Giza Governorate 12311, Egypt',
      'Cairo Festival City Mall',
    );

    expect(parsed).toEqual({
      formattedAddress: '15 El Tahrir St, Dokki, Giza Governorate 12311, Egypt',
      countryCode: 'EG',
      countryName: 'Egypt',
      regionName: 'Giza Governorate',
      cityName: 'Giza',
      district: 'Dokki',
      street: 'El Tahrir Street',
      buildingNumber: '15',
      postalCode: '12311',
      landmark: 'Cairo Festival City Mall',
    });
  });

  it('parses Places API (New) address components (longText / shortText)', () => {
    const parsed = parseGoogleAddressComponents(
      [
        { longText: '90th Street', shortText: '90th St', types: ['route'] },
        { longText: 'New Cairo 1', shortText: 'New Cairo 1', types: ['administrative_area_level_3'] },
        { longText: 'New Cairo', shortText: 'New Cairo', types: ['administrative_area_level_2'] },
        { longText: 'Cairo Governorate', shortText: 'C', types: ['administrative_area_level_1'] },
        { longText: 'Egypt', shortText: 'EG', types: ['country'] },
        { longText: '11835', shortText: '11835', types: ['postal_code'] },
      ],
      '90th Street, New Cairo, Cairo Governorate 11835, Egypt',
      '90th Street',
    );

    expect(parsed.countryCode).toBe('EG');
    expect(parsed.regionName).toBe('Cairo Governorate');
    expect(parsed.cityName).toBe('New Cairo');
    expect(parsed.district).toBe('New Cairo 1');
    expect(parsed.street).toBe('90th Street');
    expect(parsed.postalCode).toBe('11835');
    // Landmark should not duplicate pure street name
    expect(parsed.landmark).toBeUndefined();
  });

  it('matches countries by case-insensitive ISO2 code', () => {
    const countries = [
      { id: 1, iso2: 'EG', name: 'Egypt' },
      { id: 2, iso2: 'AE', name: 'United Arab Emirates' },
      { id: 3, iso2: 'SA', name: 'Saudi Arabia' },
    ];

    expect(matchCountryByIso2(countries, 'eg')?.id).toBe(1);
    expect(matchCountryByIso2(countries, 'AE')?.id).toBe(2);
    expect(matchCountryByIso2(countries, 'XX')).toBeUndefined();
    expect(matchCountryByIso2(countries, null)).toBeUndefined();
  });

  it('matches English and Arabic regions across administrative suffixes and hierarchies', () => {
    const regions = [
      { id: '1', name: 'Cairo' },
      { id: '2', name: 'Egypt / Giza' },
      { id: '3', name: 'القاهرة' },
      { id: '4', name: 'الرياض' },
    ];

    expect(matchRegionByName(regions, 'Cairo Governorate')?.id).toBe('1');
    expect(matchRegionByName(regions, 'Giza Governorate')?.id).toBe('2');
    expect(matchRegionByName(regions, 'محافظة القاهرة')?.id).toBe('3');
    expect(matchRegionByName(regions, 'منطقة الرياض')?.id).toBe('4');
    expect(matchRegionByName(regions, 'Unknown Region')).toBeUndefined();
  });

  it('validates, normalizes, formats coordinates and builds Google Maps URLs', () => {
    expect(normalizeCoordinate(30.0444123456)).toBe(30.0444123);
    expect(isValidLatLng(30.0444, 31.2357)).toBe(true);
    expect(isValidLatLng(91, 31.2357)).toBe(false);
    expect(isValidLatLng(30.0444, -181)).toBe(false);
    expect(isValidLatLng(Number.NaN, 31.2357)).toBe(false);
    expect(formatCoordinates({ lat: 30.0444, lng: 31.2357 }, 4)).toBe('30.0444, 31.2357');
    expect(buildGoogleMapsUrl({ lat: 30.0444, lng: 31.2357 }, 'place_123')).toBe(
      'https://www.google.com/maps/search/?api=1&query=30.0444%2C31.2357&query_place_id=place_123',
    );
  });
});

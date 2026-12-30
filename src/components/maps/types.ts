import type React from 'react';

export interface MapLatLng {
  lat: number;
  lng: number;
}

export type GoogleMapMode = 'picker' | 'viewer' | 'multi-marker';

export type GoogleMapType = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';

export type MapLocationSource =
  | 'search'
  | 'click'
  | 'drag'
  | 'geolocation'
  | 'manual';

export interface ParsedAddressComponents {
  formattedAddress?: string;
  countryCode?: string;
  countryName?: string;
  regionName?: string;
  cityName?: string;
  district?: string;
  street?: string;
  buildingNumber?: string;
  postalCode?: string;
  landmark?: string;
}

export interface MapLocationResult {
  coordinates: MapLatLng;
  placeId?: string;
  placeName?: string;
  formattedAddress?: string;
  address: ParsedAddressComponents;
  source: MapLocationSource;
}

export interface MapMarkerItem {
  id: string;
  position: MapLatLng;
  title?: string;
  description?: string;
  badge?: string;
  color?: string;
  meta?: Record<string, unknown>;
}

export interface MapCircleOverlay {
  id?: string;
  center: MapLatLng;
  radiusMeters: number;
  fillColor?: string;
  fillOpacity?: number;
  strokeColor?: string;
  strokeWeight?: number;
  editable?: boolean;
  draggable?: boolean;
}

export interface PlaceSearchSuggestion {
  id: string;
  placeId: string;
  primaryText: string;
  secondaryText?: string;
  fullText: string;
  rawPrediction?: unknown;
}

export interface GoogleLocationMapProps {
  /** Operational mode of the map component */
  mode?: GoogleMapMode;
  /** Controlled selected coordinates (used in 'picker' and 'viewer' modes) */
  value?: MapLatLng | null;
  /** Immediate coordinate change callback on click/drag/search/geolocation */
  onChange?: (coords: MapLatLng) => void;
  /** Rich location callback emitted after place selection or reverse geocoding */
  onLocationSelect?: (result: MapLocationResult) => void;

  /** Markers list for 'multi-marker' mode (and optional extra markers) */
  markers?: MapMarkerItem[];
  onMarkerClick?: (marker: MapMarkerItem) => void;
  renderMarkerInfo?: (marker: MapMarkerItem) => React.ReactNode;
  fitMarkersBounds?: boolean;

  /** Optional geofence / delivery radius circle overlay(s) */
  circle?: MapCircleOverlay | null;
  circles?: MapCircleOverlay[];
  onCircleChange?: (updated: { center: MapLatLng; radiusMeters: number; id?: string }) => void;

  /** Place search configuration */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Optional ISO-2 country code (e.g., 'EG') to scope/bias place search */
  countryCode?: string | null;
  /** Human-readable country name for the scope badge */
  countryName?: string | null;
  /** Allow toggling between country-scoped search and worldwide search */
  allowWorldwideToggle?: boolean;

  /** Reverse geocode coordinates automatically on map click, marker drag, or geolocation */
  reverseGeocodeOnPick?: boolean;
  /** Allow dragging the marker in picker mode */
  draggableMarker?: boolean;

  /** Map appearance & initial viewport */
  defaultCenter?: MapLatLng;
  defaultZoom?: number;
  defaultMapType?: GoogleMapType;
  /** Optional Google Maps Map ID (enables AdvancedMarkerElement when provided) */
  mapId?: string;
  /** Optional API key override (defaults to import.meta.env.VITE_GOOGLE_MAPS_APIKEY) */
  apiKey?: string;
  height?: string | number;
  showToolbar?: boolean;
  showCoordinatesBar?: boolean;
  showOpenExternal?: boolean;
  disabled?: boolean;
  className?: string;
}

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map,
  Marker,
  Pin,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { useTranslation } from 'react-i18next';
import { Loader2, MapPin, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { cn } from '@/lib/utils';
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  PICKED_LOCATION_ZOOM,
  getGoogleMapsMapId,
} from './constants';
import { GoogleMapCircle } from './GoogleMapCircle';
import { GoogleMapProvider } from './GoogleMapProvider';
import { GoogleMapSearchBox } from './GoogleMapSearchBox';
import { GoogleMapToolbar } from './GoogleMapToolbar';
import { useGeolocation, type GeolocationErrorCode } from './hooks/useGeolocation';
import type { PlaceSelectionResolved } from './hooks/usePlaceSearch';
import type {
  GoogleLocationMapProps,
  GoogleMapType,
  MapCircleOverlay,
  MapLatLng,
  MapLocationResult,
  MapLocationSource,
  MapMarkerItem,
} from './types';
import {
  formatCoordinates,
  isValidLatLng,
  normalizeLatLng,
} from './utils/address-parser';
import { reverseGeocodeCoords } from './utils/geocoding';

function geolocationErrorKey(code: GeolocationErrorCode): string {
  switch (code) {
    case 'PERMISSION_DENIED':
      return 'maps.locationPermissionDenied';
    case 'POSITION_UNAVAILABLE':
      return 'maps.locationUnavailable';
    case 'TIMEOUT':
      return 'maps.locationTimeout';
    default:
      return 'maps.geolocationUnsupported';
  }
}

function GoogleLocationMapInner({
  mode = 'picker',
  value,
  onChange,
  onLocationSelect,
  markers = [],
  onMarkerClick,
  renderMarkerInfo,
  fitMarkersBounds = true,
  circle,
  circles = [],
  onCircleChange,
  searchable,
  searchPlaceholder,
  countryCode,
  countryName,
  allowWorldwideToggle = true,
  reverseGeocodeOnPick = true,
  draggableMarker = true,
  defaultCenter = DEFAULT_MAP_CENTER,
  defaultZoom = DEFAULT_MAP_ZOOM,
  defaultMapType = 'roadmap',
  mapId,
  height = '360px',
  showToolbar = true,
  showCoordinatesBar = true,
  showOpenExternal = true,
  disabled = false,
  className,
}: GoogleLocationMapProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const mapDomId = useId();
  const map = useMap(mapDomId);
  const geocodingLib = useMapsLibrary('geocoding');

  const containerRef = useRef<HTMLDivElement>(null);
  const geocodeReqIdRef = useRef(0);
  const lastEmittedRef = useRef<MapLatLng | null>(null);

  const resolvedMapId = getGoogleMapsMapId(mapId);
  const isPicker = mode === 'picker';
  const isMultiMarker = mode === 'multi-marker';
  const showSearch = searchable ?? isPicker;

  const validControlledCoords = useMemo(() => {
    if (value && isValidLatLng(value.lat, value.lng)) {
      return normalizeLatLng(value);
    }
    return null;
  }, [value]);

  const [internalCoords, setInternalCoords] = useState<MapLatLng | null>(
    validControlledCoords,
  );
  const activeCoords = value !== undefined ? validControlledCoords : internalCoords;

  const [mapType, setMapType] = useState<GoogleMapType>(defaultMapType);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [resolvedSummary, setResolvedSummary] = useState<string>('');
  const [resolvedPlaceId, setResolvedPlaceId] = useState<string | undefined>(undefined);
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);

  const {
    locate,
    isLocating,
    errorCode: geoErrorCode,
    clearError: clearGeoError,
  } = useGeolocation();

  const geocoder = useMemo(
    () => (geocodingLib ? new geocodingLib.Geocoder() : null),
    [geocodingLib],
  );

  // Sync fullscreen state with browser Fullscreen API
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el || typeof document === 'undefined') return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen?.();
    }
  }, []);

  // Pan map smoothly when controlled coordinates change externally (e.g. manual lat/lng input)
  useEffect(() => {
    if (!map || !activeCoords) return;
    const prev = lastEmittedRef.current;
    const changedExternally =
      !prev ||
      Math.abs(prev.lat - activeCoords.lat) > 1e-6 ||
      Math.abs(prev.lng - activeCoords.lng) > 1e-6;

    if (changedExternally) {
      map.panTo(activeCoords);
      const currentZoom = map.getZoom();
      if (typeof currentZoom === 'number' && currentZoom < 14) {
        map.setZoom(PICKED_LOCATION_ZOOM);
      }
      lastEmittedRef.current = activeCoords;
    }
  }, [map, activeCoords]);

  // Fit bounds when in multi-marker mode
  useEffect(() => {
    if (!map || !isMultiMarker || !fitMarkersBounds || markers.length === 0) return;
    if (typeof google === 'undefined' || !google.maps?.LatLngBounds) return;

    if (markers.length === 1) {
      map.panTo(markers[0].position);
      map.setZoom(PICKED_LOCATION_ZOOM);
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    for (const m of markers) {
      if (isValidLatLng(m.position.lat, m.position.lng)) {
        bounds.extend(m.position);
      }
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, 48);
    }
  }, [map, isMultiMarker, fitMarkersBounds, markers]);

  const emitCoordsAndGeocode = useCallback(
    async (coords: MapLatLng, source: MapLocationSource) => {
      const normalized = normalizeLatLng(coords);
      lastEmittedRef.current = normalized;
      if (value === undefined) {
        setInternalCoords(normalized);
      }
      onChange?.(normalized);

      if (!reverseGeocodeOnPick || !geocoder) {
        onLocationSelect?.({
          coordinates: normalized,
          address: {},
          source,
        });
        return;
      }

      const reqId = ++geocodeReqIdRef.current;
      setIsReverseGeocoding(true);
      try {
        const geo = await reverseGeocodeCoords(geocoder, normalized);
        if (geocodeReqIdRef.current !== reqId) return;

        setResolvedSummary(geo?.formattedAddress ?? '');
        setResolvedPlaceId(geo?.placeId);

        onLocationSelect?.({
          coordinates: normalized,
          placeId: geo?.placeId,
          placeName: geo?.address.landmark,
          formattedAddress: geo?.formattedAddress,
          address: geo?.address ?? {},
          source,
        });
      } catch {
        if (geocodeReqIdRef.current !== reqId) return;
        onLocationSelect?.({
          coordinates: normalized,
          address: {},
          source,
        });
      } finally {
        if (geocodeReqIdRef.current === reqId) {
          setIsReverseGeocoding(false);
        }
      }
    },
    [value, onChange, onLocationSelect, reverseGeocodeOnPick, geocoder],
  );

  const handleMapClick = useCallback(
    (e: MapMouseEvent) => {
      if (!isPicker || disabled) return;
      const latLng = e.detail?.latLng;
      if (!latLng) return;
      clearGeoError();
      void emitCoordsAndGeocode({ lat: latLng.lat, lng: latLng.lng }, 'click');
    },
    [isPicker, disabled, clearGeoError, emitCoordsAndGeocode],
  );

  const handleMarkerDragEnd = useCallback(
    (e: google.maps.MapMouseEvent) => {
      if (!isPicker || disabled) return;
      const lat = e.latLng?.lat();
      const lng = e.latLng?.lng();
      if (typeof lat !== 'number' || typeof lng !== 'number') return;
      clearGeoError();
      void emitCoordsAndGeocode({ lat, lng }, 'drag');
    },
    [isPicker, disabled, clearGeoError, emitCoordsAndGeocode],
  );

  const handleSearchSelect = useCallback(
    (resolved: PlaceSelectionResolved) => {
      clearGeoError();
      const { result, viewport } = resolved;
      const coords = normalizeLatLng(result.coordinates);
      lastEmittedRef.current = coords;

      if (value === undefined) {
        setInternalCoords(coords);
      }

      setResolvedSummary(result.formattedAddress ?? '');
      setResolvedPlaceId(result.placeId);

      if (map) {
        if (viewport) {
          map.fitBounds(viewport);
        } else {
          map.panTo(coords);
          map.setZoom(PICKED_LOCATION_ZOOM);
        }
      }

      onChange?.(coords);
      onLocationSelect?.(result);
    },
    [clearGeoError, value, map, onChange, onLocationSelect],
  );

  const handleLocateMe = useCallback(async () => {
    const coords = await locate();
    if (!coords) return;
    if (map) {
      map.panTo(coords);
      map.setZoom(PICKED_LOCATION_ZOOM);
    }
    void emitCoordsAndGeocode(coords, 'geolocation');
  }, [locate, map, emitCoordsAndGeocode]);

  const activeMarker: MapMarkerItem | undefined = useMemo(
    () => markers.find((m) => m.id === activeMarkerId),
    [markers, activeMarkerId],
  );

  const allCircles: MapCircleOverlay[] = useMemo(() => {
    const list = [...circles];
    if (circle) list.unshift(circle);
    return list;
  }, [circle, circles]);

  const initialCenter = activeCoords ?? markers[0]?.position ?? defaultCenter;
  const initialZoom = activeCoords ? PICKED_LOCATION_ZOOM : defaultZoom;
  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      ref={containerRef}
      className={cn(
        'flex flex-col gap-2 rounded-[18px] border border-border bg-card p-3',
        isFullscreen && 'h-screen w-screen rounded-none bg-background p-4',
        className,
      )}
    >
      {showSearch && (
        <GoogleMapSearchBox
          countryCode={countryCode}
          countryName={countryName}
          allowWorldwideToggle={allowWorldwideToggle}
          language={language}
          placeholder={searchPlaceholder}
          disabled={disabled}
          onSelect={handleSearchSelect}
        />
      )}

      {showToolbar && (
        <GoogleMapToolbar
          mapType={mapType}
          onMapTypeChange={setMapType}
          showLocateButton={isPicker}
          isLocating={isLocating}
          onLocate={() => void handleLocateMe()}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          coordinates={activeCoords}
          placeId={resolvedPlaceId}
          showCoordinatesBar={showCoordinatesBar}
          showOpenExternal={showOpenExternal}
          disabled={disabled}
        />
      )}

      {geoErrorCode && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{t(geolocationErrorKey(geoErrorCode))}</span>
          </div>
          <button
            type="button"
            onClick={clearGeoError}
            className="text-[11px] font-medium underline hover:no-underline"
          >
            OK
          </button>
        </div>
      )}

      <div
        style={{ height: isFullscreen ? 'calc(100vh - 160px)' : resolvedHeight }}
        className="relative w-full overflow-hidden rounded-lg border border-border bg-muted/30"
      >
        <Map
          id={mapDomId}
          defaultCenter={initialCenter}
          defaultZoom={initialZoom}
          mapTypeId={mapType}
          mapId={resolvedMapId}
          gestureHandling="greedy"
          disableDefaultUI={true}
          zoomControl={true}
          clickableIcons={!isPicker}
          onClick={handleMapClick}
          style={{ width: '100%', height: '100%' }}
        >
          {/* Single pin for picker / viewer modes */}
          {!isMultiMarker && activeCoords && (
            resolvedMapId ? (
              <AdvancedMarker
                position={activeCoords}
                draggable={isPicker && draggableMarker && !disabled}
                onDragEnd={handleMarkerDragEnd}
              >
                <Pin />
              </AdvancedMarker>
            ) : (
              <Marker
                position={activeCoords}
                draggable={isPicker && draggableMarker && !disabled}
                onDragEnd={handleMarkerDragEnd}
              />
            )
          )}

          {/* Multiple markers for multi-marker mode (or extra markers) */}
          {markers.map((marker) =>
            resolvedMapId ? (
              <AdvancedMarker
                key={marker.id}
                position={marker.position}
                title={marker.title}
                onClick={() => {
                  setActiveMarkerId(marker.id);
                  onMarkerClick?.(marker);
                }}
              >
                <Pin background={marker.color} />
              </AdvancedMarker>
            ) : (
              <Marker
                key={marker.id}
                position={marker.position}
                title={marker.title}
                onClick={() => {
                  setActiveMarkerId(marker.id);
                  onMarkerClick?.(marker);
                }}
              />
            ),
          )}

          {activeMarker && (
            <InfoWindow
              position={activeMarker.position}
              onCloseClick={() => setActiveMarkerId(null)}
            >
              {renderMarkerInfo ? (
                renderMarkerInfo(activeMarker)
              ) : (
                <div className="max-w-[220px] space-y-1 p-0.5 text-[#1d1d1f]">
                  {activeMarker.title && (
                    <div className="text-xs font-semibold">{activeMarker.title}</div>
                  )}
                  {activeMarker.badge && (
                    <span className="inline-block rounded-full bg-[#0066cc]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0066cc]">
                      {activeMarker.badge}
                    </span>
                  )}
                  {activeMarker.description && (
                    <div className="text-[11px] text-[#6e6e73]">
                      {activeMarker.description}
                    </div>
                  )}
                </div>
              )}
            </InfoWindow>
          )}

          {/* Optional radius / geofence circles */}
          {allCircles.map((c, index) => (
            <GoogleMapCircle
              key={c.id ?? `circle-${index}`}
              circle={c}
              onChange={onCircleChange}
            />
          ))}
        </Map>

        {isReverseGeocoding && (
          <div className="pointer-events-none absolute bottom-2 start-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-popover/90 backdrop-blur-md px-3 py-1 text-[11px] font-medium text-popover-foreground">
            <Loader2 className="h-3 w-3 animate-spin text-primary-text" />
            <span>{t('maps.resolvingAddress')}</span>
          </div>
        )}
      </div>

      {/* Status footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[11px] text-muted-foreground">
        <div className="flex min-w-0 items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary-text" />
          <span className="truncate">
            {resolvedSummary
              ? resolvedSummary
              : activeCoords
                ? `${t('maps.selectedLocation')}: ${formatCoordinates(activeCoords, 6)}`
                : isPicker
                  ? t('maps.clickOrDragHint')
                  : t('maps.noLocationSelected')}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Reusable, multi-functional Google Maps component supporting:
 * - `'picker'`: interactive search, click-to-pin, draggable pin, geolocation & reverse geocoding
 * - `'viewer'`: read-only location pin preview with map controls & external Google Maps link
 * - `'multi-marker'`: display multiple markers with auto-fit bounds and info windows
 * - Optional geofence / delivery radius `circle` / `circles` overlays
 */
export function GoogleLocationMap(props: GoogleLocationMapProps) {
  return (
    <GoogleMapProvider apiKey={props.apiKey} fallbackHeight={props.height}>
      <GoogleLocationMapInner {...props} />
    </GoogleMapProvider>
  );
}

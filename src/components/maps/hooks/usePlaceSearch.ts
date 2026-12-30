import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { MapLocationResult, PlaceSearchSuggestion } from '../types';
import {
  normalizeLatLng,
  parseGoogleAddressComponents,
  type RawGoogleAddressComponent,
} from '../utils/address-parser';
import { forwardGeocodeQuery } from '../utils/geocoding';

interface UsePlaceSearchOptions {
  countryCode?: string | null;
  language?: string;
  debounceMs?: number;
}

export interface PlaceSelectionResolved {
  result: MapLocationResult;
  viewport?: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral | null;
}

export function usePlaceSearch({
  countryCode,
  language = 'en',
  debounceMs = 250,
}: UsePlaceSearchOptions) {
  const placesLib = useMapsLibrary('places');
  const geocodingLib = useMapsLibrary('geocoding');

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSearchSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [isWorldwide, setIsWorldwide] = useState(!countryCode);
  const [hasSearched, setHasSearched] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const legacyServiceRef = useRef<google.maps.places.AutocompleteService | null>(null);
  const preferLegacyRef = useRef(false);
  const requestIdRef = useRef(0);

  const geocoder = useMemo(
    () => (geocodingLib ? new geocodingLib.Geocoder() : null),
    [geocodingLib],
  );

  // Reset worldwide default when countryCode switches from empty to present
  useEffect(() => {
    if (!countryCode) {
      setIsWorldwide(true);
    }
  }, [countryCode]);

  const activeCountryCode = useMemo(() => {
    if (isWorldwide || !countryCode) return undefined;
    const trimmed = countryCode.trim().toUpperCase();
    return /^[A-Z]{2}$/.test(trimmed) ? trimmed : undefined;
  }, [isWorldwide, countryCode]);

  const ensureSessionToken = useCallback(() => {
    if (!placesLib) return null;
    if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
      sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
    }
    return sessionTokenRef.current;
  }, [placesLib]);

  const resetSessionToken = useCallback(() => {
    sessionTokenRef.current = null;
  }, []);

  const fetchLegacySuggestions = useCallback(
    async (inputText: string): Promise<PlaceSearchSuggestion[]> => {
      if (!placesLib) return [];
      if (!legacyServiceRef.current && placesLib.AutocompleteService) {
        legacyServiceRef.current = new placesLib.AutocompleteService();
      }
      const service = legacyServiceRef.current;
      if (!service) return [];

      const request: google.maps.places.AutocompletionRequest = {
        input: inputText,
        sessionToken: ensureSessionToken() ?? undefined,
        language,
      };
      if (activeCountryCode) {
        request.componentRestrictions = { country: activeCountryCode };
      }

      return new Promise((resolve) => {
        service.getPlacePredictions(request, (predictions, status) => {
          if (
            status === google.maps.places.PlacesServiceStatus.OK &&
            Array.isArray(predictions)
          ) {
            resolve(
              predictions.map((p) => ({
                id: p.place_id,
                placeId: p.place_id,
                primaryText: p.structured_formatting?.main_text || p.description,
                secondaryText: p.structured_formatting?.secondary_text || undefined,
                fullText: p.description,
              })),
            );
          } else {
            resolve([]);
          }
        });
      });
    },
    [placesLib, ensureSessionToken, language, activeCountryCode],
  );

  // Debounced autocomplete query
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 || !placesLib) {
      setSuggestions([]);
      setIsSearching(false);
      if (trimmed.length === 0) {
        setHasSearched(false);
      }
      return;
    }

    const currentReqId = ++requestIdRef.current;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const AutocompleteSuggestionCtor = (placesLib as any).AutocompleteSuggestion;
        if (!preferLegacyRef.current && AutocompleteSuggestionCtor?.fetchAutocompleteSuggestions) {
          try {
            const req: Record<string, unknown> = {
              input: trimmed,
              language,
              sessionToken: ensureSessionToken() ?? undefined,
            };
            if (activeCountryCode) {
              req.includedRegionCodes = [activeCountryCode.toLowerCase()];
            }
            const response =
              await AutocompleteSuggestionCtor.fetchAutocompleteSuggestions(req);
            if (requestIdRef.current !== currentReqId) return;

            const mapped: PlaceSearchSuggestion[] = (response?.suggestions ?? [])
              .map((item: any) => {
                const pred = item?.placePrediction;
                if (!pred) return null;
                const primary =
                  pred.mainText?.text ?? pred.text?.text ?? '';
                const secondary = pred.secondaryText?.text ?? undefined;
                const full = pred.text?.text ?? [primary, secondary].filter(Boolean).join(', ');
                return {
                  id: pred.placeId || full,
                  placeId: pred.placeId,
                  primaryText: primary || full,
                  secondaryText: secondary,
                  fullText: full,
                  rawPrediction: pred,
                } as PlaceSearchSuggestion;
              })
              .filter(Boolean);

            setSuggestions(mapped);
            setHasSearched(true);
            setIsSearching(false);
            return;
          } catch {
            // Fall back transparently to Legacy Places AutocompleteService
            preferLegacyRef.current = true;
          }
        }

        const legacyResults = await fetchLegacySuggestions(trimmed);
        if (requestIdRef.current !== currentReqId) return;
        setSuggestions(legacyResults);
        setHasSearched(true);
      } catch {
        if (requestIdRef.current !== currentReqId) return;
        setSuggestions([]);
        setHasSearched(true);
      } finally {
        if (requestIdRef.current === currentReqId) {
          setIsSearching(false);
        }
      }
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [
    query,
    placesLib,
    debounceMs,
    language,
    activeCountryCode,
    ensureSessionToken,
    fetchLegacySuggestions,
  ]);

  const resolveSuggestion = useCallback(
    async (suggestion: PlaceSearchSuggestion): Promise<PlaceSelectionResolved | null> => {
      setIsResolving(true);
      try {
        // 1. Try Places API (New) Place.fetchFields when rawPrediction supports toPlace()
        const rawPred = suggestion.rawPrediction as
          | { toPlace?: () => google.maps.places.Place }
          | undefined;
        if (rawPred && typeof rawPred.toPlace === 'function') {
          try {
            const place = rawPred.toPlace();
            await place.fetchFields({
              fields: [
                'location',
                'displayName',
                'formattedAddress',
                'addressComponents',
                'viewport',
              ],
            });
            if (place.location) {
              const coords = normalizeLatLng({
                lat: place.location.lat(),
                lng: place.location.lng(),
              });
              const placeName = place.displayName ?? suggestion.primaryText;
              const parsed = parseGoogleAddressComponents(
                place.addressComponents as unknown as RawGoogleAddressComponent[] | undefined,
                place.formattedAddress ?? suggestion.fullText,
                placeName,
              );
              resetSessionToken();
              return {
                result: {
                  coordinates: coords,
                  placeId: place.id ?? suggestion.placeId,
                  placeName,
                  formattedAddress: place.formattedAddress ?? suggestion.fullText,
                  address: parsed,
                  source: 'search',
                },
                viewport: place.viewport ?? null,
              };
            }
          } catch {
            // Fallback to Geocoder by placeId below
          }
        }

        // 2. Fallback: resolve via Geocoder.geocode({ placeId })
        if (geocoder && suggestion.placeId) {
          const response = await geocoder.geocode({ placeId: suggestion.placeId });
          const primary = response?.results?.[0];
          const loc = primary?.geometry?.location;
          if (primary && loc) {
            const coords = normalizeLatLng({ lat: loc.lat(), lng: loc.lng() });
            const parsed = parseGoogleAddressComponents(
              primary.address_components,
              primary.formatted_address,
              suggestion.primaryText,
            );
            resetSessionToken();
            return {
              result: {
                coordinates: coords,
                placeId: primary.place_id || suggestion.placeId,
                placeName: suggestion.primaryText,
                formattedAddress: primary.formatted_address || suggestion.fullText,
                address: parsed,
                source: 'search',
              },
              viewport: primary.geometry?.viewport ?? null,
            };
          }
        }

        return null;
      } finally {
        setIsResolving(false);
      }
    },
    [geocoder, resetSessionToken],
  );

  const searchDirect = useCallback(
    async (text?: string): Promise<PlaceSelectionResolved | null> => {
      const target = (text ?? query).trim();
      if (!target || !geocoder) return null;
      setIsResolving(true);
      try {
        const result = await forwardGeocodeQuery(geocoder, target, activeCountryCode);
        if (!result) return null;
        return { result, viewport: null };
      } catch {
        return null;
      } finally {
        setIsResolving(false);
      }
    },
    [query, geocoder, activeCountryCode],
  );

  const clear = useCallback(() => {
    requestIdRef.current++;
    setQuery('');
    setSuggestions([]);
    setHasSearched(false);
    setIsSearching(false);
    resetSessionToken();
  }, [resetSessionToken]);

  return {
    query,
    setQuery,
    suggestions,
    isSearching,
    isResolving,
    hasSearched,
    isWorldwide,
    setIsWorldwide,
    activeCountryCode,
    resolveSuggestion,
    searchDirect,
    clear,
  };
}

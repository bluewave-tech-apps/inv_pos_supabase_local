import { useCallback, useState } from 'react';
import type { MapLatLng } from '../types';
import { normalizeLatLng } from '../utils/address-parser';

export type GeolocationErrorCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'UNKNOWN';

export function useGeolocation() {
  const [isLocating, setIsLocating] = useState(false);
  const [errorCode, setErrorCode] = useState<GeolocationErrorCode | null>(null);

  const clearError = useCallback(() => {
    setErrorCode(null);
  }, []);

  const locate = useCallback((): Promise<MapLatLng | null> => {
    if (
      typeof window === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      setErrorCode('UNSUPPORTED');
      return Promise.resolve(null);
    }

    setIsLocating(true);
    setErrorCode(null);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setIsLocating(false);
          resolve(
            normalizeLatLng({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          );
        },
        (err) => {
          setIsLocating(false);
          switch (err.code) {
            case err.PERMISSION_DENIED:
              setErrorCode('PERMISSION_DENIED');
              break;
            case err.POSITION_UNAVAILABLE:
              setErrorCode('POSITION_UNAVAILABLE');
              break;
            case err.TIMEOUT:
              setErrorCode('TIMEOUT');
              break;
            default:
              setErrorCode('UNKNOWN');
          }
          resolve(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000,
        },
      );
    });
  }, []);

  return {
    locate,
    isLocating,
    errorCode,
    clearError,
  };
}

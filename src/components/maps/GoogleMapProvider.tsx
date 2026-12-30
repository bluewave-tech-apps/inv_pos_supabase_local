import React, { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2, MapPinOff } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getGoogleMapsApiKey } from './constants';

interface GoogleMapProviderProps {
  apiKey?: string;
  children: React.ReactNode;
  fallbackHeight?: string | number;
}

const GOOGLE_MAPS_LIBRARIES = ['places', 'geocoding'];

export function GoogleMapProvider({
  apiKey,
  children,
  fallbackHeight = '320px',
}: GoogleMapProviderProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [isClient, setIsClient] = useState(false);
  const [authError, setAuthError] = useState(false);

  const resolvedApiKey = getGoogleMapsApiKey(apiKey);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as { gm_authFailure?: () => void };
    const previousHandler = win.gm_authFailure;

    win.gm_authFailure = () => {
      setAuthError(true);
      previousHandler?.();
    };

    return () => {
      win.gm_authFailure = previousHandler;
    };
  }, []);

  const containerStyle: React.CSSProperties = {
    minHeight: typeof fallbackHeight === 'number' ? `${fallbackHeight}px` : fallbackHeight,
  };

  if (!isClient) {
    return (
      <div
        style={containerStyle}
        className="flex items-center justify-center rounded-lg border border-border bg-muted/40 text-xs text-muted-foreground"
      >
        <Loader2 className="h-4 w-4 animate-spin me-2" />
        <span>{t('maps.loadingMap')}</span>
      </div>
    );
  }

  if (!resolvedApiKey) {
    return (
      <Alert variant="destructive" className="my-1">
        <MapPinOff className="h-4 w-4" />
        <AlertTitle>{t('maps.missingApiKeyTitle')}</AlertTitle>
        <AlertDescription>{t('maps.missingApiKeyDescription')}</AlertDescription>
      </Alert>
    );
  }

  if (authError) {
    return (
      <Alert variant="destructive" className="my-1">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>{t('maps.loadErrorTitle')}</AlertTitle>
        <AlertDescription>{t('maps.loadErrorDescription')}</AlertDescription>
      </Alert>
    );
  }

  return (
    <APIProvider
      apiKey={resolvedApiKey}
      language={language}
      libraries={GOOGLE_MAPS_LIBRARIES}
      onError={() => setAuthError(true)}
    >
      {children}
    </APIProvider>
  );
}

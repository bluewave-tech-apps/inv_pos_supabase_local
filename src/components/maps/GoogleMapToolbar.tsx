import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GoogleMapType, MapLatLng } from './types';
import { buildGoogleMapsUrl, formatCoordinates } from './utils/address-parser';

interface GoogleMapToolbarProps {
  mapType: GoogleMapType;
  onMapTypeChange: (type: GoogleMapType) => void;
  showLocateButton?: boolean;
  isLocating?: boolean;
  onLocate?: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  coordinates?: MapLatLng | null;
  placeId?: string;
  showCoordinatesBar?: boolean;
  showOpenExternal?: boolean;
  disabled?: boolean;
}

export function GoogleMapToolbar({
  mapType,
  onMapTypeChange,
  showLocateButton = true,
  isLocating = false,
  onLocate,
  isFullscreen,
  onToggleFullscreen,
  coordinates,
  placeId,
  showCoordinatesBar = true,
  showOpenExternal = true,
  disabled = false,
}: GoogleMapToolbarProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const mapTypes: Array<{ id: GoogleMapType; label: string }> = [
    { id: 'roadmap', label: t('maps.mapTypeRoadmap') },
    { id: 'satellite', label: t('maps.mapTypeSatellite') },
    { id: 'hybrid', label: t('maps.mapTypeHybrid') },
  ];

  const handleCopy = async () => {
    if (!coordinates) return;
    try {
      await navigator.clipboard.writeText(formatCoordinates(coordinates, 7));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      {/* Left: Map type selector */}
      <div className="inline-flex items-center rounded-full border border-border bg-secondary/80 p-0.5">
        <Layers className="mx-1.5 h-3.5 w-3.5 text-muted-foreground" />
        {mapTypes.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onMapTypeChange(item.id)}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
              mapType === item.id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Right: Actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        {showCoordinatesBar && coordinates && (
          <button
            type="button"
            onClick={() => void handleCopy()}
            title={t('maps.copyCoordinates')}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-1 font-mono text-[11px] text-foreground hover:bg-muted"
          >
            <span>{formatCoordinates(coordinates, 5)}</span>
            {copied ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3 text-muted-foreground" />
            )}
          </button>
        )}

        {showLocateButton && onLocate && (
          <button
            type="button"
            disabled={disabled || isLocating}
            onClick={onLocate}
            title={t('maps.myLocation')}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-secondary disabled:opacity-50 cursor-pointer"
          >
            {isLocating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-text" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-primary-text" />
            )}
            <span className="hidden sm:inline">
              {isLocating ? t('maps.locating') : t('maps.myLocation')}
            </span>
          </button>
        )}

        {showOpenExternal && coordinates && (
          <a
            href={buildGoogleMapsUrl(coordinates, placeId)}
            target="_blank"
            rel="noopener noreferrer"
            title={t('maps.openInGoogleMaps')}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground shadow-sm hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">{t('maps.openInGoogleMaps')}</span>
          </a>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? t('maps.exitFullscreen') : t('maps.fullscreen')}
          aria-label={isFullscreen ? t('maps.exitFullscreen') : t('maps.fullscreen')}
          className="inline-flex items-center justify-center rounded-md border border-border bg-background p-1.5 text-muted-foreground shadow-sm hover:bg-muted hover:text-foreground"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}

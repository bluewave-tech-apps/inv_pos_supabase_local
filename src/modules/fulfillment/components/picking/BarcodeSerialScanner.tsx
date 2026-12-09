/**
 * Barcode & Serial Number Scanner Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/picking/BarcodeSerialScanner
 */

import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Barcode, Scan, CheckCircle2, X } from 'lucide-react';

interface BarcodeSerialScannerProps {
  onScan: (scannedValue: string) => void;
  scannedSerials?: string[];
  onRemoveSerial?: (serial: string) => void;
  targetQuantity?: number;
  placeholder?: string;
  autoFocus?: boolean;
}

export const BarcodeSerialScanner: React.FC<BarcodeSerialScannerProps> = ({
  onScan,
  scannedSerials = [],
  onRemoveSerial,
  targetQuantity,
  placeholder,
  autoFocus = true,
}) => {
  const { t } = useTranslation('fulfillment');
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const resolvedPlaceholder = placeholder ?? t('components.barcodeScanner.defaultPlaceholder');

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = inputValue.trim();
      if (trimmed) {
        onScan(trimmed);
        setInputValue('');
      }
    }
  };

  const handleManualSubmit = () => {
    const trimmed = inputValue.trim();
    if (trimmed) {
      onScan(trimmed);
      setInputValue('');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Scan className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground animate-pulse" />
          <Input
            ref={inputRef}
            type="text"
            placeholder={resolvedPlaceholder}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            className="ps-9 font-mono"
            dir="ltr"
          />
        </div>
        <Button type="button" onClick={handleManualSubmit} disabled={!inputValue.trim()}>
          {t('components.barcodeScanner.addBtn')}
        </Button>
      </div>

      {scannedSerials.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs text-muted-foreground">
            <span>
              {targetQuantity
                ? t('components.barcodeScanner.capturedSerialsWithTarget', {
                    count: scannedSerials.length,
                    target: targetQuantity,
                  })
                : t('components.barcodeScanner.capturedSerials', {
                    count: scannedSerials.length,
                  })}
            </span>
            {targetQuantity && scannedSerials.length >= targetQuantity && (
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> {t('components.barcodeScanner.targetReached')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 bg-muted/30 rounded border">
            {scannedSerials.map((sn, idx) => (
              <Badge
                key={idx}
                variant="secondary"
                className="font-mono text-xs gap-1 ps-2 pe-1 py-0.5"
                dir="ltr"
              >
                <Barcode className="h-3 w-3 text-muted-foreground" />
                {sn}
                {onRemoveSerial && (
                  <button
                    type="button"
                    onClick={() => onRemoveSerial(sn)}
                    className="hover:bg-muted rounded-full p-0.5"
                  >
                    <X className="h-2.5 w-2.5 text-muted-foreground hover:text-destructive" />
                  </button>
                )}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

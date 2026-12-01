/**
 * Mobile Barcode Scanner & Quantity Entry Pad Component
 * Uses @zxing/browser for camera scanning and supports handheld hardware scanners.
 * Feature: 019-stock-count-management (T035)
 */

import React, { useState, useEffect, useRef } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Camera,
  CameraOff,
  Barcode,
  Plus,
  Minus,
  CheckCircle2,
  ScanLine,
  RefreshCw,
  Package,
} from 'lucide-react';
import {
  useStockCountScannerStore,
  type ScannerItemTarget,
} from '../../stores/stock-count-scanner.store';
import { formatQty4 } from '../../utils/count-math';

interface MobileCountScannerProps {
  sessionId: string;
  warehouseId: string;
  onResolveBarcode: (barcode: string) => Promise<ScannerItemTarget | null>;
  onSubmitCount: (params: {
    inventoryItemId: string;
    physicalQuantity: string;
    scannedBarcode?: string;
    locationId?: string | null;
    batchId?: string | null;
  }) => Promise<void>;
  isLoading?: boolean;
}

export const MobileCountScanner: React.FC<MobileCountScannerProps> = ({
  sessionId,
  warehouseId,
  onResolveBarcode,
  onSubmitCount,
  isLoading = false,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const codeReaderRef = useRef<BrowserMultiFormatReader | null>(null);

  const {
    cameraActive,
    setCameraActive,
    activeItem,
    setActiveItem,
    inputQuantity,
    setInputQuantity,
    lastScannedBarcode,
    setScannedBarcode,
    recordRecentEntry,
    recentEntries,
    resetScanner,
  } = useStockCountScannerStore();

  const [barcodeInput, setBarcodeInput] = useState('');
  const [isResolving, setIsResolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Handle hardware barcode scanner / manual input submission
  const handleBarcodeSubmit = async (barcode: string) => {
    if (!barcode.trim()) return;
    setIsResolving(true);
    setErrorMsg(null);
    try {
      const target = await onResolveBarcode(barcode.trim());
      if (target) {
        setActiveItem(target);
        setScannedBarcode(barcode.trim());
      } else {
        setErrorMsg(`Unrecognized barcode: ${barcode}`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Barcode resolution failed');
    } finally {
      setIsResolving(false);
      setBarcodeInput('');
    }
  };

  const lastCameraScanRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });

  // Start camera video stream
  useEffect(() => {
    if (cameraActive && videoRef.current) {
      const codeReader = new BrowserMultiFormatReader();
      codeReaderRef.current = codeReader;

      let controls: any = null;
      let cancelled = false;
      codeReader
        .decodeFromVideoDevice(undefined, videoRef.current, (result) => {
          if (result) {
            const scannedText = result.getText()?.trim();
            const now = Date.now();
            if (
              scannedText &&
              (scannedText !== lastCameraScanRef.current.code ||
                now - lastCameraScanRef.current.ts > 1500)
            ) {
              lastCameraScanRef.current = { code: scannedText, ts: now };
              handleBarcodeSubmit(scannedText);
            }
          }
        })
        .then((c) => {
          if (cancelled) {
            c?.stop?.();
            return;
          }
          controls = c;
        })
        .catch(() => {
          if (!cancelled) {
            setErrorMsg('Camera access denied or camera not found.');
            setCameraActive(false);
          }
        });

      return () => {
        cancelled = true;
        if (controls) controls.stop();
        const videoEl = videoRef.current;
        const stream = videoEl?.srcObject as MediaStream | null | undefined;
        if (stream && typeof stream.getTracks === 'function') {
          stream.getTracks().forEach((track) => track.stop());
        }
        if (videoEl) {
          videoEl.srcObject = null;
        }
        (codeReader as any)?.reset?.();
      };
    } else if (codeReaderRef.current) {
      (codeReaderRef.current as any)?.reset?.();
    }
  }, [cameraActive]);

  // Adjust numeric count pad
  const addQuantity = (delta: number) => {
    const current = parseFloat(inputQuantity) || 0;
    const next = Math.max(0, current + delta);
    setInputQuantity(formatQty4(next));
  };

  const handleConfirmSubmit = async () => {
    if (!activeItem) return;
    try {
      await onSubmitCount({
        inventoryItemId: activeItem.inventoryItemId,
        physicalQuantity: inputQuantity,
        scannedBarcode: lastScannedBarcode ?? undefined,
        locationId: activeItem.locationId,
        batchId: activeItem.batchId,
      });

      recordRecentEntry({
        inventoryItemId: activeItem.inventoryItemId,
        productName: activeItem.productName,
        quantity: inputQuantity,
      });

      resetScanner();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record count entry');
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {/* Top Controls: Camera toggle & Scanner input */}
      <Card className="shadow-sm border">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Scan barcode or enter SKU..."
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleBarcodeSubmit(barcodeInput)}
                className="pl-9 h-10 font-mono text-sm"
                autoFocus
              />
            </div>
            <Button
              type="button"
              variant={cameraActive ? 'destructive' : 'outline'}
              size="icon"
              onClick={() => setCameraActive(!cameraActive)}
              title={cameraActive ? 'Stop Camera' : 'Start Camera Scanner'}
            >
              {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            </Button>
          </div>

          {cameraActive && (
            <div className="relative overflow-hidden rounded-md border bg-black aspect-video flex items-center justify-center">
              <video ref={videoRef} className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-2 border-primary/50 pointer-events-none flex items-center justify-center">
                <ScanLine className="w-12 h-12 text-primary animate-pulse" />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 bg-destructive/15 border border-destructive/30 text-destructive text-xs rounded-md">
              {errorMsg}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active Item Card & Numeric Pad */}
      {activeItem ? (
        <Card className="shadow-md border-primary/40 bg-card">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary" /> {activeItem.productName}
                </CardTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant="outline" className="font-mono text-xs">
                    SKU: {activeItem.sku}
                  </Badge>
                  {activeItem.locationCode && (
                    <Badge variant="secondary" className="text-xs">
                      Loc: {activeItem.locationCode}
                    </Badge>
                  )}
                  {activeItem.batchNumber && (
                    <Badge variant="secondary" className="text-xs">
                      Batch: {activeItem.batchNumber}
                    </Badge>
                  )}
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={resetScanner} className="text-xs h-7">
                Change
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 pt-2 space-y-4">
            {/* Quantity Display */}
            <div className="flex items-center justify-center py-2 bg-muted/40 rounded-lg border">
              <span className="text-3xl font-extrabold font-mono tracking-tight text-foreground">
                {inputQuantity}
              </span>
              <span className="text-xs text-muted-foreground ml-2 self-end mb-1">
                {activeItem.unitOfMeasure}
              </span>
            </div>

            {/* Quick Increment Buttons */}
            <div className="grid grid-cols-4 gap-2">
              <Button type="button" variant="outline" onClick={() => addQuantity(1)}>
                +1
              </Button>
              <Button type="button" variant="outline" onClick={() => addQuantity(5)}>
                +5
              </Button>
              <Button type="button" variant="outline" onClick={() => addQuantity(10)}>
                +10
              </Button>
              <Button type="button" variant="outline" onClick={() => addQuantity(-1)}>
                -1
              </Button>
            </div>

            {/* Submit Entry Button */}
            <Button
              className="w-full h-12 text-base font-semibold flex items-center justify-center gap-2 shadow-sm"
              onClick={handleConfirmSubmit}
              disabled={isLoading || isResolving}
            >
              <CheckCircle2 className="w-5 h-5" />
              {isLoading ? 'Recording Count...' : 'Submit Physical Count'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="text-center py-8 border rounded-lg bg-card text-muted-foreground p-6">
          <Barcode className="w-10 h-10 mx-auto text-muted-foreground/60 mb-2" />
          <p className="font-medium text-foreground text-sm">Scan a barcode or enter SKU</p>
          <p className="text-xs mt-1">Point your camera or barcode scanner at any shelf, bin, or product label.</p>
        </div>
      )}

      {/* Recent Entries Strip */}
      {recentEntries.length > 0 && (
        <Card className="shadow-none border">
          <CardHeader className="p-3 pb-1">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase">Recent Entries Recorded</h4>
          </CardHeader>
          <CardContent className="p-3 pt-0">
            <div className="divide-y text-xs">
              {recentEntries.slice(0, 5).map((entry, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between">
                  <span className="truncate max-w-[240px] font-medium">{entry.productName}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">{entry.quantity}</span>
                    <span className="text-[10px] text-muted-foreground">{entry.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

/**
 * POS Camera & Hardware QR / Barcode Scanner + Code Preview Modal
 * Supports live camera scanning (@zxing/browser), HID keyboard-wedge scanning,
 * database barcode/SKU/QR lookup, and QR/Barcode visual generation for previewed items.
 */

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import QRCode from 'qrcode';
import {
  Barcode,
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  QrCode,
  Plus,
  Package,
  Keyboard,
  RefreshCw,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { lookupPOSProductByBarcodeServerFn } from '../api/pos-checkout.api';
import { usePOSCartStore } from '../stores/pos-cart.store';
import type { POSLookupItem } from './POSProductGrid';

export interface PosBarcodeScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouseId: string;
  terminalId?: string | null;
  storeId?: string | null;
  branchId?: string | null;
  currencyCode?: string;
  enableBarcodeAutoAdd?: boolean;
  stockCheckMode?: 'STRICT' | 'WARN';
  includeOtherWarehouses?: boolean;
  initialMode?: 'read' | 'show';
  previewItem?: POSLookupItem | null;
  catalogItems?: POSLookupItem[];
}

/**
 * Generates a deterministic Code-128-style visual bar pattern SVG from a code string
 */
function renderLinearBarcodeSvg(value: string, ariaLabel: string): React.ReactNode {
  const clean = value.trim() || 'POS-ITEM';
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 6;
  // Start guard
  bars.push({ x: cursor, w: 2 });
  cursor += 4;
  bars.push({ x: cursor, w: 1 });
  cursor += 3;

  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    const w1 = (code % 3) + 1;
    const g1 = ((code >> 2) % 2) + 1;
    const w2 = ((code >> 3) % 3) + 1;
    const g2 = ((code >> 5) % 2) + 1;
    bars.push({ x: cursor, w: w1 });
    cursor += w1 + g1;
    bars.push({ x: cursor, w: w2 });
    cursor += w2 + g2;
  }

  // Stop guard
  bars.push({ x: cursor, w: 2 });
  cursor += 3;
  bars.push({ x: cursor, w: 1 });
  cursor += 6;

  return (
    <svg
      viewBox={`0 0 ${Math.max(cursor, 120)} 56`}
      className="w-full max-w-[320px] h-16 mx-auto bg-white rounded px-2 py-1 border"
      role="img"
      aria-label={ariaLabel}
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={4} width={b.w} height={36} fill="#0f172a" />
      ))}
      <text
        x={Math.max(cursor, 120) / 2}
        y={51}
        textAnchor="middle"
        fill="#0f172a"
        fontSize="9"
        fontFamily="monospace"
        fontWeight="bold"
      >
        {clean}
      </text>
    </svg>
  );
}

export function PosBarcodeScannerModal({
  open,
  onOpenChange,
  warehouseId,
  terminalId,
  storeId,
  branchId,
  currencyCode = '$',
  enableBarcodeAutoAdd = true,
  stockCheckMode = 'STRICT',
  includeOtherWarehouses = false,
  initialMode = 'read',
  previewItem = null,
  catalogItems = [],
}: PosBarcodeScannerModalProps) {
  const { t } = useTranslation('pos');
  const [activeTab, setActiveTab] = useState<'read' | 'show'>(initialMode);
  const [manualCode, setManualCode] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [matchedProduct, setMatchedProduct] = useState<POSLookupItem | null>(previewItem);
  const [selectedShowItem, setSelectedShowItem] = useState<POSLookupItem | null>(
    previewItem ?? catalogItems[0] ?? null
  );
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  // Camera state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScannedRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });
  const inputRef = useRef<HTMLInputElement | null>(null);

  // QR data URL state for "show" tab (avoids raw SVG HTML injection)
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const cameraTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { customerId, items, addItem } = usePOSCartStore();

  useEffect(() => {
    if (open) {
      setActiveTab(initialMode);
      if (previewItem) {
        setSelectedShowItem(previewItem);
        setMatchedProduct(previewItem);
      } else if (!selectedShowItem && catalogItems.length > 0) {
        setSelectedShowItem(catalogItems[0]);
      }
      setFeedback(null);
      setCameraError(null);
    } else {
      stopCamera();
    }
  }, [open, initialMode, previewItem]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    const target = selectedShowItem ?? matchedProduct ?? previewItem;
    if (!target) {
      setQrDataUrl('');
      return;
    }
    const payload = JSON.stringify({
      barcode: target.barcode || target.sku,
      sku: target.sku,
      inventoryCode: target.inventoryCode,
      variant: target.variantName,
      price: target.unitPrice,
    });
    QRCode.toDataURL(payload, {
      margin: 1,
      width: 176,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [selectedShowItem, matchedProduct, previewItem]);

  const stopCamera = () => {
    if (cameraTimerRef.current) {
      clearTimeout(cameraTimerRef.current);
      cameraTimerRef.current = null;
    }
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      controlsRef.current = null;
    }
    const videoEl = videoRef.current;
    const stream = videoEl?.srcObject as MediaStream | null | undefined;
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
    setIsCameraActive(false);
  };

  const startCamera = async (deviceIdOverride?: string) => {
    setCameraError(null);
    stopCamera();
    try {
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      setVideoDevices(devices);
      const chosenId =
        deviceIdOverride ||
        selectedDeviceId ||
        devices.find((d) => /back|rear|environment/i.test(d.label))?.deviceId ||
        devices[0]?.deviceId;

      if (!chosenId && devices.length === 0) {
        setCameraError(t('cartOps.scanner.noCameraDetected'));
        return;
      }

      if (chosenId) {
        setSelectedDeviceId(chosenId);
      }
      setIsCameraActive(true);

      // Wait a tick for video element to mount
      cameraTimerRef.current = setTimeout(async () => {
        if (!videoRef.current) return;
        try {
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoDevice(
            chosenId || undefined,
            videoRef.current,
            (result) => {
              if (result) {
                const text = result.getText()?.trim();
                const now = Date.now();
                if (
                  text &&
                  (text !== lastScannedRef.current.code ||
                    now - lastScannedRef.current.ts > 2000)
                ) {
                  lastScannedRef.current = { code: text, ts: now };
                  void executeLookup(text, 'CAMERA');
                }
              }
            }
          );
          controlsRef.current = controls;
        } catch (err: any) {
          setIsCameraActive(false);
          setCameraError(err?.message || t('cartOps.scanner.cameraStreamError'));
        }
      }, 80);
    } catch (err: any) {
      setIsCameraActive(false);
      setCameraError(err?.message || t('cartOps.scanner.cameraInitError'));
    }
  };

  const handleAddMatchedItem = (item: POSLookupItem): boolean => {
    const avail = Number(item.quantityAvailable);
    const inCartQty = Number(
      items.find((i) => i.inventoryItemId === item.inventoryItemId)?.quantity ?? 0
    );

    if (stockCheckMode === 'STRICT' && avail <= inCartQty) {
      setFeedback({
        type: 'error',
        message: t('cartOps.scanner.strictStockError', {
          name: item.name,
          variant: item.variantName,
          avail: avail.toFixed(0),
          unit: item.unitSymbol,
          inCart: inCartQty,
        }),
      });
      return false;
    }

    addItem({
      inventoryItemId: item.inventoryItemId,
      productId: item.productId,
      productVariantId: item.productVariantId,
      sku: item.sku,
      barcode: item.barcode,
      name: item.name,
      variantName: item.variantName,
      unitOfMeasureId: item.unitOfMeasureId,
      unitSymbol: item.unitSymbol,
      unitPrice: item.unitPrice,
      basePrice: item.unitPrice,
      availableStock: item.quantityAvailable,
      priceListId: item.priceListId ?? null,
      priceListVersionId: item.priceListVersionId ?? null,
      priceListCode: item.priceListCode ?? null,
      priceSource: item.priceSource ?? 'DEFAULT_PRICE_LIST',
    });

    if (avail <= inCartQty && stockCheckMode === 'WARN') {
      setFeedback({
        type: 'warning',
        message: t('cartOps.scanner.warnStockAdded', {
          name: item.name,
          variant: item.variantName,
          avail: avail.toFixed(0),
          unit: item.unitSymbol,
        }),
      });
    } else {
      setFeedback({
        type: 'success',
        message: t('cartOps.scanner.addedToCart', {
          name: item.name,
          variant: item.variantName,
          currency: currencyCode,
          price: Number(item.unitPrice).toFixed(2),
        }),
      });
    }
    return true;
  };

  const executeLookup = async (rawCode: string, source: 'CAMERA' | 'DEVICE') => {
    const trimmed = rawCode.trim();
    if (!trimmed || !warehouseId) return;

    setIsLookingUp(true);
    setFeedback(null);
    try {
      const res = await lookupPOSProductByBarcodeServerFn({
        data: {
          warehouseId,
          code: trimmed,
          posTerminalId: terminalId ?? null,
          customerId: customerId ?? null,
          storeId: storeId ?? null,
          branchId: branchId ?? null,
          includeOtherWarehouses,
        },
      });

      const found = (res.matched ?? res.candidates?.[0] ?? null) as POSLookupItem | null;
      if (!found) {
        setMatchedProduct(null);
        setFeedback({
          type: 'error',
          message: t('cartOps.scanner.notFoundError', {
            code: res.extractedCode || trimmed,
          }),
        });
        return;
      }

      setMatchedProduct(found);
      setSelectedShowItem(found);

      if (enableBarcodeAutoAdd) {
        handleAddMatchedItem(found);
      } else {
        setFeedback({
          type: 'success',
          message: t('cartOps.scanner.matchedPreview', {
            source:
              source === 'CAMERA'
                ? t('cartOps.scanner.sourceCamera')
                : t('cartOps.scanner.sourceDevice'),
            name: found.name,
            variant: found.variantName,
            avail: Number(found.quantityAvailable).toFixed(0),
            unit: found.unitSymbol,
          }),
        });
      }
      if (source === 'DEVICE') {
        setManualCode('');
        inputRef.current?.focus();
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || t('cartOps.scanner.lookupFailed'),
      });
    } finally {
      setIsLookingUp(false);
    }
  };

  const displayItem = selectedShowItem ?? matchedProduct ?? previewItem;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) stopCamera();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-primary" />
            {t('cartOps.scanner.title')}
          </DialogTitle>
          <DialogDescription>
            {t('cartOps.scanner.description')}
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            const nextTab = v as 'read' | 'show';
            setActiveTab(nextTab);
            if (nextTab === 'show') {
              stopCamera();
            }
          }}
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="read" className="gap-1.5 text-xs">
              <Camera className="w-3.5 h-3.5" />
              {t('cartOps.scanner.tabScan')}
            </TabsTrigger>
            <TabsTrigger value="show" className="gap-1.5 text-xs">
              <QrCode className="w-3.5 h-3.5" />
              {t('cartOps.scanner.tabShow')}
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: CAMERA + HARDWARE SCANNER */}
          <TabsContent value="read" className="space-y-4 pt-2">
            {/* Hardware / Direct Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeLookup(manualCode, 'DEVICE');
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Keyboard className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={inputRef}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder={t('cartOps.scanner.inputPlaceholder')}
                  className="ps-9 font-mono text-xs"
                  autoFocus={!isCameraActive}
                />
              </div>
              <Button type="submit" size="sm" disabled={isLookingUp || !manualCode.trim()}>
                {isLookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : t('cartOps.scanner.lookupBtn')}
              </Button>
            </form>

            {/* Camera Controls & Live Stream */}
            <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={isCameraActive ? 'default' : 'outline'} className="text-[11px]">
                    {isCameraActive ? t('cartOps.scanner.cameraLive') : t('cartOps.scanner.cameraIdle')}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {enableBarcodeAutoAdd ? t('cartOps.scanner.autoAddOn') : t('cartOps.scanner.previewMode')}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  {videoDevices.length > 1 && (
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => {
                        setSelectedDeviceId(e.target.value);
                        if (isCameraActive) {
                          void startCamera(e.target.value);
                        }
                      }}
                      className="h-8 rounded border bg-background px-2 text-xs max-w-[180px]"
                    >
                      {videoDevices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || t('cartOps.scanner.cameraNumber', { num: i + 1 })}
                        </option>
                      ))}
                    </select>
                  )}

                  {isCameraActive ? (
                    <Button type="button" variant="destructive" size="sm" onClick={stopCamera}>
                      <CameraOff className="w-3.5 h-3.5 me-1.5" />
                      {t('cartOps.scanner.stopCamera')}
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" size="sm" onClick={() => startCamera()}>
                      <Camera className="w-3.5 h-3.5 me-1.5" />
                      {t('cartOps.scanner.startCamera')}
                    </Button>
                  )}
                </div>
              </div>

              {cameraError && (
                <div className="p-2.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}

              {isCameraActive && (
                <div className="relative rounded-md overflow-hidden bg-black aspect-video max-h-[220px] mx-auto flex items-center justify-center">
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                  />
                  <div className="pointer-events-none absolute inset-6 border-2 border-primary/70 rounded-lg shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                </div>
              )}
            </div>

            {feedback && (
              <div
                className={`p-2.5 rounded-md border text-xs flex items-center gap-2 ${
                  feedback.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : feedback.type === 'warning'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-destructive/40 bg-destructive/10 text-destructive'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {/* Matched Product Card */}
            {matchedProduct && (
              <div className="p-3 rounded-lg border bg-card flex items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-sm text-foreground">
                    {matchedProduct.name}{' '}
                    <span className="text-muted-foreground font-normal">
                      ({matchedProduct.variantName})
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {t('cartOps.scanner.skuLabel', { sku: matchedProduct.sku })}
                    {matchedProduct.barcode
                      ? t('cartOps.scanner.barcodeSep', { barcode: matchedProduct.barcode })
                      : ''}
                  </div>
                  <div className="flex items-center gap-2 pt-0.5">
                    <Badge
                      variant={
                        Number(matchedProduct.quantityAvailable) > 0 ? 'default' : 'destructive'
                      }
                      className="text-[10px]"
                    >
                      {t('cartOps.scanner.availBadge', {
                        avail: Number(matchedProduct.quantityAvailable).toFixed(0),
                        unit: matchedProduct.unitSymbol,
                      })}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {t('cartOps.scanner.stockBreakdown', {
                        onHand: Number(matchedProduct.quantityOnHand).toFixed(0),
                        reserved: Number(matchedProduct.quantityReserved).toFixed(0),
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-base font-bold text-primary">
                    {currencyCode}
                    {Number(matchedProduct.unitPrice).toFixed(2)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => {
                        setSelectedShowItem(matchedProduct);
                        setActiveTab('show');
                      }}
                    >
                      <QrCode className="w-3.5 h-3.5 me-1" />
                      {t('cartOps.scanner.showCodeBtn')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={
                        stockCheckMode === 'STRICT' &&
                        Number(matchedProduct.quantityAvailable) <= 0
                      }
                      onClick={() => handleAddMatchedItem(matchedProduct)}
                    >
                      <Plus className="w-3.5 h-3.5 me-1" />
                      {t('cartOps.scanner.addToCartBtn')}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>

          {/* TAB 2: SHOW PRODUCT QR & BARCODE */}
          <TabsContent value="show" className="space-y-4 pt-2">
            {catalogItems.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground shrink-0">
                  {t('cartOps.scanner.productVariantLabel')}
                </span>
                <select
                  value={displayItem?.inventoryItemId || ''}
                  onChange={(e) => {
                    const found = catalogItems.find(
                      (c) => c.inventoryItemId === e.target.value
                    );
                    if (found) setSelectedShowItem(found);
                  }}
                  className="flex-1 h-8 rounded-md border bg-background px-2 text-xs"
                >
                  {catalogItems.map((c) => (
                    <option key={c.inventoryItemId} value={c.inventoryItemId}>
                      {c.name} — {c.variantName} ({c.barcode || c.sku})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!displayItem ? (
              <div className="py-10 text-center text-muted-foreground text-xs">
                <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                {t('cartOps.scanner.emptyShow')}
              </div>
            ) : (
              <div className="rounded-xl border bg-card p-4 space-y-4 text-center">
                <div>
                  <h4 className="font-bold text-base text-foreground">{displayItem.name}</h4>
                  <p className="text-xs text-muted-foreground">{displayItem.variantName}</p>
                  <div className="flex items-center justify-center gap-2 mt-1.5">
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {t('cartOps.scanner.skuLabel', { sku: displayItem.sku })}
                    </Badge>
                    <Badge
                      variant={
                        Number(displayItem.quantityAvailable) > 0 ? 'default' : 'destructive'
                      }
                      className="text-[11px]"
                    >
                      {t('cartOps.scanner.stockBadge', {
                        avail: Number(displayItem.quantityAvailable).toFixed(0),
                        unit: displayItem.unitSymbol,
                      })}
                    </Badge>
                    <Badge variant="secondary" className="text-[11px]">
                      {currencyCode}
                      {Number(displayItem.unitPrice).toFixed(2)}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-2">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                      <QrCode className="w-3.5 h-3.5" /> {t('cartOps.scanner.qrCodeTitle')}
                    </div>
                    {qrDataUrl ? (
                      <div className="w-40 h-40 mx-auto bg-white p-2 rounded-lg border shadow-xs flex items-center justify-center">
                        <img
                          src={qrDataUrl}
                          alt={t('cartOps.scanner.qrAlt', { sku: displayItem.sku })}
                          className="h-36 w-36 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-40 h-40 mx-auto bg-muted animate-pulse rounded-lg" />
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                      <Barcode className="w-3.5 h-3.5" /> {t('cartOps.scanner.barcodeTitle')}
                    </div>
                    {renderLinearBarcodeSvg(
                      displayItem.barcode || displayItem.sku || displayItem.inventoryCode,
                      t('cartOps.scanner.barcodeAria', {
                        code: displayItem.barcode || displayItem.sku || displayItem.inventoryCode,
                      })
                    )}
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {t('cartOps.scanner.primaryCode')}{' '}
                      <strong>{displayItem.barcode || displayItem.sku}</strong>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="w-full max-w-[220px]"
                      disabled={
                        stockCheckMode === 'STRICT' && Number(displayItem.quantityAvailable) <= 0
                      }
                      onClick={() => handleAddMatchedItem(displayItem)}
                    >
                      <Plus className="w-3.5 h-3.5 me-1" />
                      {t('cartOps.scanner.addThisVariantBtn')}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Batch & Serial Number Entry Modal
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/receiving/BatchSerialEntryModal
 */

import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Barcode,
  Plus,
  Trash2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Wand2,
  RotateCcw,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import type { TrackingItemInput } from '../../schemas/purchase-receipt.schema';
import { DatePicker } from '@/components/ui/date-picker';
import { checkSerialConflictsServerFn } from '../../api/purchase-receiving.api';
import {
  MAX_SERIAL_NUMBER_LENGTH,
  findDuplicateSerialIndices,
  generateRemainingSerials,
  normalizeSerialPrefix,
  parseWholeSerialQuantity,
} from '../../utils/serial-generator';

interface BatchSerialEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  line: {
    lineIndex: number;
    productName: string;
    sku: string;
    inventoryItemId: string;
    receivedQuantity: string;
    trackingItems: TrackingItemInput[];
  } | null;
  onSave: (lineIndex: number, items: TrackingItemInput[]) => void;
}

const getLocalTodayStr = () => format(new Date(), 'yyyy-MM-dd');

export const BatchSerialEntryModal: React.FC<BatchSerialEntryModalProps> = ({
  isOpen,
  onClose,
  line,
  onSave,
}) => {
  const [trackingType, setTrackingType] = useState<'BATCH' | 'SERIAL'>('BATCH');

  // Batch Form State
  const [batchNumber, setBatchNumber] = useState('');
  const [manufactureDate, setManufactureDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  // Serial Form State
  const [serialInput, setSerialInput] = useState('');
  const [serialList, setSerialList] = useState<string[]>([]);
  const [serialPrefix, setSerialPrefix] = useState('');
  const [startNumberInput, setStartNumberInput] = useState('1');
  const [paddingWidth, setPaddingWidth] = useState<number>(4);
  const [dbConflicts, setDbConflicts] = useState<Set<string>>(new Set());
  const [isCheckingConflicts, setIsCheckingConflicts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (line) {
      if (line.trackingItems && line.trackingItems.length > 0) {
        const first = line.trackingItems[0];
        setTrackingType(first.trackingType);
        if (first.trackingType === 'BATCH') {
          setBatchNumber(first.batchNumber || '');
          setManufactureDate(first.manufactureDate || '');
          setExpiryDate(first.expiryDate || '');
          setSerialList([]);
        } else {
          setBatchNumber(`LOT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`);
          setManufactureDate(getLocalTodayStr());
          setExpiryDate('');
          setSerialList(
            line.trackingItems
              .map((ti) => ti.serialNumber?.trim().toUpperCase())
              .filter((s): s is string => Boolean(s))
          );
        }
      } else {
        // Reset defaults
        setTrackingType('BATCH');
        setBatchNumber(`LOT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`);
        setManufactureDate(getLocalTodayStr());
        setExpiryDate('');
        setSerialList([]);
      }
      setSerialInput('');
      setSerialPrefix('');
      setStartNumberInput('1');
      setPaddingWidth(4);
      setDbConflicts(new Set());
      setError(null);
    }
  }, [line]);

  const requiredQty = line ? parseWholeSerialQuantity(line.receivedQuantity) : null;
  const todayStr = getLocalTodayStr();
  const expiryMinDate =
    manufactureDate && manufactureDate > todayStr ? manufactureDate : todayStr;

  const remainingCount =
    requiredQty !== null ? Math.max(0, requiredQty - serialList.length) : 0;

  const duplicateIndices = useMemo(() => findDuplicateSerialIndices(serialList), [serialList]);

  const parsedStartNumber = useMemo(() => {
    const num = Number(startNumberInput);
    if (!Number.isInteger(num) || num < 0) return null;
    return num;
  }, [startNumberInput]);

  const previewInfo = useMemo(() => {
    if (
      !serialPrefix.trim() ||
      requiredQty === null ||
      remainingCount <= 0 ||
      parsedStartNumber === null
    ) {
      return null;
    }
    try {
      const res = generateRemainingSerials({
        prefix: serialPrefix,
        startNumber: parsedStartNumber,
        paddingWidth,
        targetQty: requiredQty,
        existingSerials: serialList,
        blockedSerials: dbConflicts,
      });
      if (res.generated.length === 0) return null;
      return {
        first: res.generated[0],
        last: res.generated[res.generated.length - 1],
        count: res.generated.length,
      };
    } catch {
      return null;
    }
  }, [serialPrefix, requiredQty, remainingCount, parsedStartNumber, paddingWidth, serialList, dbConflicts]);

  const activeDbConflictIndices = useMemo(() => {
    const indices = new Set<number>();
    serialList.forEach((raw, idx) => {
      const norm = raw.trim().toUpperCase();
      if (norm && dbConflicts.has(norm)) {
        indices.add(idx);
      }
    });
    return indices;
  }, [serialList, dbConflicts]);

  if (!line) return null;

  const runDbConflictCheck = async (candidates: string[]): Promise<string[]> => {
    const unique = Array.from(
      new Set(candidates.map((s) => s.trim().toUpperCase()).filter(Boolean))
    );
    if (unique.length === 0) return [];

    setIsCheckingConflicts(true);
    try {
      const conflicts = await checkSerialConflictsServerFn({
        data: { serialNumbers: unique },
      });
      if (conflicts.length > 0) {
        setDbConflicts((prev) => {
          const next = new Set(prev);
          conflicts.forEach((c) => next.add(c.trim().toUpperCase()));
          return next;
        });
      }
      return conflicts;
    } catch {
      // Non-fatal during interactive preview; final server validation remains authoritative
      return [];
    } finally {
      setIsCheckingConflicts(false);
    }
  };

  const handleAddSerial = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (requiredQty === null) {
      setError('Serial number tracking requires a whole number Received Qty greater than 0.');
      return;
    }

    const trimmed = serialInput.trim().toUpperCase();
    if (!trimmed) return;

    if (trimmed.length > MAX_SERIAL_NUMBER_LENGTH) {
      setError(`Serial number cannot exceed ${MAX_SERIAL_NUMBER_LENGTH} characters.`);
      return;
    }

    if (serialList.some((s) => s.trim().toUpperCase() === trimmed)) {
      setError(`Serial number ${trimmed} has already been entered.`);
      return;
    }

    if (serialList.length >= requiredQty) {
      setError(`All ${requiredQty} required serial numbers have already been registered.`);
      return;
    }

    setSerialList((prev) => [...prev, trimmed]);
    setSerialInput('');
    setError(null);

    const conflicts = await runDbConflictCheck([trimmed]);
    if (conflicts.length > 0) {
      setError(`Serial number ${trimmed} already exists in company inventory.`);
    }
  };

  const handleGenerateSerials = async () => {
    setError(null);
    if (requiredQty === null) {
      setError('Serial number tracking requires a whole number Received Qty greater than 0.');
      return;
    }
    if (!normalizeSerialPrefix(serialPrefix)) {
      setError('Please enter a serial prefix before generating.');
      return;
    }
    if (parsedStartNumber === null) {
      setError('Start number must be a whole number (0 or greater).');
      return;
    }
    if (remainingCount <= 0) {
      setError(`All ${requiredQty} required serial numbers are already registered.`);
      return;
    }

    try {
      const { generated, nextStartNumber } = generateRemainingSerials({
        prefix: serialPrefix,
        startNumber: parsedStartNumber,
        paddingWidth,
        targetQty: requiredQty,
        existingSerials: serialList,
        blockedSerials: dbConflicts,
      });

      setSerialList((prev) => [...prev, ...generated]);
      setStartNumberInput(String(nextStartNumber));

      const conflicts = await runDbConflictCheck(generated);
      if (conflicts.length > 0) {
        setError(
          `${conflicts.length} generated serial(s) already exist in company inventory. Click "Skip & Regenerate Conflicts" or edit them below.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate serial numbers.');
    }
  };

  const handleResolveDbConflicts = async () => {
    if (requiredQty === null || !normalizeSerialPrefix(serialPrefix)) return;
    setError(null);

    const kept = serialList.filter((s) => {
      const norm = s.trim().toUpperCase();
      return norm && !dbConflicts.has(norm);
    });

    const startFrom = parsedStartNumber ?? 1;
    try {
      const { generated, nextStartNumber } = generateRemainingSerials({
        prefix: serialPrefix,
        startNumber: startFrom,
        paddingWidth,
        targetQty: requiredQty,
        existingSerials: kept,
        blockedSerials: dbConflicts,
      });

      setSerialList([...kept, ...generated]);
      setStartNumberInput(String(nextStartNumber));

      const newConflicts = await runDbConflictCheck(generated);
      if (newConflicts.length > 0) {
        setError(
          `${newConflicts.length} replacement serial(s) also exist in DB. Click "Skip & Regenerate Conflicts" again to advance past them.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate conflict-free serials.');
    }
  };

  const handleUpdateSerial = (idx: number, nextValue: string) => {
    setError(null);
    setSerialList((prev) => prev.map((item, i) => (i === idx ? nextValue.toUpperCase() : item)));
  };

  const handleBlurSerial = async (idx: number) => {
    const current = serialList[idx] ?? '';
    const trimmed = current.trim().toUpperCase();
    if (trimmed !== current) {
      setSerialList((prev) => prev.map((item, i) => (i === idx ? trimmed : item)));
    }
    if (trimmed) {
      await runDbConflictCheck([trimmed]);
    }
  };

  const handleRemoveSerial = (idx: number) => {
    setSerialList((prev) => prev.filter((_, i) => i !== idx));
    setError(null);
  };

  const handleClearAllSerials = () => {
    setSerialList([]);
    setDbConflicts(new Set());
    setError(null);
  };

  const handleSave = async () => {
    setError(null);
    if (!line.inventoryItemId) {
      setError('Inventory Item ID missing for this line.');
      return;
    }

    if (trackingType === 'BATCH') {
      if (!batchNumber.trim()) {
        setError('Batch number is required.');
        return;
      }
      if (manufactureDate && manufactureDate > todayStr) {
        setError('Manufacture date cannot be in the future.');
        return;
      }
      if (expiryDate && expiryDate < todayStr) {
        setError('Batch expiry date cannot be in the past.');
        return;
      }
      if (expiryDate && manufactureDate && expiryDate < manufactureDate) {
        setError('Expiry date must be on or after manufacture date.');
        return;
      }

      onSave(line.lineIndex, [
        {
          inventoryItemId: line.inventoryItemId,
          trackingType: 'BATCH',
          batchNumber: batchNumber.trim(),
          manufactureDate: manufactureDate || undefined,
          expiryDate: expiryDate || undefined,
          quantity: line.receivedQuantity,
        },
      ]);
      onClose();
      return;
    }

    if (requiredQty === null) {
      setError('Serial number tracking requires a whole number Received Qty greater than 0.');
      return;
    }

    const normalizedList = serialList.map((s) => s.trim().toUpperCase());
    setSerialList(normalizedList);

    if (normalizedList.some((s) => !s)) {
      setError('Empty serial number rows are not allowed. Fill or remove empty rows.');
      return;
    }

    if (normalizedList.some((s) => s.length > MAX_SERIAL_NUMBER_LENGTH)) {
      setError(`Each serial number must be ${MAX_SERIAL_NUMBER_LENGTH} characters or fewer.`);
      return;
    }

    if (normalizedList.length !== requiredQty) {
      setError(
        `Registered serial numbers (${normalizedList.length}) must strictly equal received quantity (${requiredQty}).`
      );
      return;
    }

    const dupes = findDuplicateSerialIndices(normalizedList);
    if (dupes.size > 0) {
      setError('Duplicate serial numbers detected in list. Every serial number must be unique.');
      return;
    }

    const conflicts = await runDbConflictCheck(normalizedList);
    if (conflicts.length > 0) {
      setError(
        `${conflicts.length} serial number(s) already exist in company inventory (${conflicts.slice(0, 3).join(', ')}${conflicts.length > 3 ? '...' : ''}).`
      );
      return;
    }

    const items: TrackingItemInput[] = normalizedList.map((sn) => ({
      inventoryItemId: line.inventoryItemId,
      trackingType: 'SERIAL',
      serialNumber: sn,
      quantity: '1.0000',
    }));

    onSave(line.lineIndex, items);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Barcode className="h-5 w-5 text-primary" />
            Batch & Serial Number Tracking
          </DialogTitle>
          <DialogDescription>
            Register manufacturer batch lots or unique serial numbers for inbound inventory.
          </DialogDescription>
        </DialogHeader>

        {/* Item Banner */}
        <div className="p-3 bg-muted/40 rounded-lg flex justify-between items-center text-sm border">
          <div>
            <div className="font-semibold text-foreground">{line.productName}</div>
            <div className="text-xs text-muted-foreground">SKU: {line.sku}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Received Qty</div>
            <div className="font-mono font-bold text-foreground">{line.receivedQuantity}</div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-md text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Selector */}
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={trackingType === 'BATCH' ? 'default' : 'outline'}
            onClick={() => {
              setTrackingType('BATCH');
              setError(null);
            }}
            className="flex-1"
          >
            Batch / Lot Tracking
          </Button>
          <Button
            type="button"
            size="sm"
            variant={trackingType === 'SERIAL' ? 'default' : 'outline'}
            onClick={() => {
              setTrackingType('SERIAL');
              setError(null);
            }}
            className="flex-1"
          >
            Unique Serial Numbers
          </Button>
        </div>

        {/* BATCH TRACKING FORM */}
        {trackingType === 'BATCH' && (
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Batch / Lot Number *
              </label>
              <Input
                placeholder="e.g. BATCH-2026-A1"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="h-9 font-mono text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Manufacture Date
                </label>
                <DatePicker
                  value={manufactureDate}
                  onChange={(nextMfg) => {
                    setManufactureDate(nextMfg);
                    if (expiryDate && nextMfg && expiryDate < nextMfg) {
                      setExpiryDate('');
                    }
                  }}
                  maxDate={todayStr}
                  allowClear
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Expiry Date
                </label>
                <DatePicker
                  value={expiryDate}
                  onChange={setExpiryDate}
                  minDate={expiryMinDate}
                  allowClear
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* SERIAL NUMBER TRACKING FORM */}
        {trackingType === 'SERIAL' && (
          <div className="space-y-3 pt-2">
            {requiredQty === null && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 rounded-md text-xs flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Serial tracking requires a whole number Received Qty greater than 0 (current:{' '}
                  <span className="font-mono font-semibold">{line.receivedQuantity}</span>).
                </span>
              </div>
            )}

            {/* Status & Clear All */}
            <div className="flex justify-between items-center text-xs">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">
                  Registered Serials:{' '}
                  <span className="font-mono font-semibold text-foreground">
                    {serialList.length} / {requiredQty ?? line.receivedQuantity}
                  </span>
                </span>
                {isCheckingConflicts && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" /> Checking DB...
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {serialList.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClearAllSerials}
                    className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive gap-1"
                  >
                    <RotateCcw className="h-3 w-3" /> Clear All
                  </Button>
                )}
                {requiredQty !== null && serialList.length === requiredQty ? (
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 gap-1 text-[11px]">
                    <CheckCircle2 className="h-3 w-3" /> Complete
                  </Badge>
                ) : requiredQty !== null ? (
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-600 gap-1 text-[11px]">
                    Pending {remainingCount} more
                  </Badge>
                ) : null}
              </div>
            </div>

            {/* Bulk Prefix Generator */}
            <div className="p-3 rounded-lg border bg-muted/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Wand2 className="h-3.5 w-3.5 text-primary" />
                  Auto-Generate by Prefix
                </span>
                {previewInfo && (
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Preview: <span className="text-foreground">{previewInfo.first}</span>
                    {previewInfo.count > 1 && (
                      <>
                        {' → '}
                        <span className="text-foreground">{previewInfo.last}</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-5">
                  <label className="text-[11px] text-muted-foreground mb-1 block">
                    Serial Prefix
                  </label>
                  <Input
                    placeholder="e.g. SN- or CHOC-"
                    value={serialPrefix}
                    onChange={(e) => {
                      setSerialPrefix(e.target.value.toUpperCase());
                      setError(null);
                    }}
                    className="h-8 font-mono text-xs"
                    disabled={requiredQty === null || remainingCount === 0}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[11px] text-muted-foreground mb-1 block">
                    Start #
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={startNumberInput}
                    onChange={(e) => setStartNumberInput(e.target.value)}
                    className="h-8 font-mono text-xs"
                    disabled={requiredQty === null || remainingCount === 0}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[11px] text-muted-foreground mb-1 block">
                    Digits
                  </label>
                  <select
                    value={paddingWidth}
                    onChange={(e) => setPaddingWidth(Number(e.target.value))}
                    disabled={requiredQty === null || remainingCount === 0}
                    className="w-full h-8 px-2 rounded-md border border-input bg-background text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value={3}>3 (001)</option>
                    <option value={4}>4 (0001)</option>
                    <option value={5}>5 (00001)</option>
                    <option value={6}>6 (000001)</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleGenerateSerials}
                    disabled={
                      requiredQty === null ||
                      remainingCount === 0 ||
                      !serialPrefix.trim() ||
                      parsedStartNumber === null ||
                      isCheckingConflicts
                    }
                    className="w-full h-8 text-xs gap-1"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Generate {remainingCount > 0 ? remainingCount : ''}
                  </Button>
                </div>
              </div>
            </div>

            {/* DB Conflict Quick Resolution Banner */}
            {activeDbConflictIndices.size > 0 && (
              <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-md text-xs flex items-center justify-between gap-2">
                <span className="text-amber-600 dark:text-amber-400">
                  {activeDbConflictIndices.size} serial(s) already exist in company inventory.
                </span>
                {normalizeSerialPrefix(serialPrefix) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleResolveDbConflicts}
                    disabled={isCheckingConflicts}
                    className="h-7 text-[11px] shrink-0"
                  >
                    Skip &amp; Regenerate Conflicts
                  </Button>
                )}
              </div>
            )}

            {/* Single Manual Scan / Add */}
            <form onSubmit={handleAddSerial} className="flex gap-2">
              <Input
                placeholder="Scan barcode or type single serial number..."
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                className="h-9 font-mono text-sm"
                disabled={requiredQty === null || remainingCount === 0}
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={requiredQty === null || !serialInput.trim() || remainingCount === 0}
                className="gap-1 h-9"
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
            </form>

            {/* Editable List of Serials */}
            <div className="max-h-60 overflow-y-auto border rounded-md divide-y text-xs">
              {serialList.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">
                  No serial numbers registered yet. Enter a prefix to generate or scan above.
                </div>
              ) : (
                serialList.map((sn, idx) => {
                  const trimmed = sn.trim().toUpperCase();
                  const isEmpty = !trimmed;
                  const isDup = duplicateIndices.has(idx);
                  const isDbConflict = activeDbConflictIndices.has(idx);
                  const isTooLong = trimmed.length > MAX_SERIAL_NUMBER_LENGTH;
                  const hasRowIssue = isEmpty || isDup || isDbConflict || isTooLong;

                  return (
                    <div
                      key={idx}
                      className={`p-1.5 px-2 flex items-center gap-2 hover:bg-muted/30 ${
                        hasRowIssue ? 'bg-destructive/5' : ''
                      }`}
                    >
                      <span className="font-mono text-muted-foreground w-8 text-right shrink-0">
                        {idx + 1}.
                      </span>
                      <Input
                        value={sn}
                        maxLength={MAX_SERIAL_NUMBER_LENGTH}
                        onChange={(e) => handleUpdateSerial(idx, e.target.value)}
                        onBlur={() => handleBlurSerial(idx)}
                        aria-label={`Serial number ${idx + 1}`}
                        className={`h-7 font-mono text-xs flex-1 ${
                          hasRowIssue ? 'border-destructive focus-visible:ring-destructive' : ''
                        }`}
                      />
                      {isEmpty && (
                        <Badge variant="destructive" className="text-[10px] shrink-0">
                          Empty
                        </Badge>
                      )}
                      {isDup && (
                        <Badge variant="destructive" className="text-[10px] shrink-0">
                          Duplicate
                        </Badge>
                      )}
                      {!isDup && isDbConflict && (
                        <Badge
                          variant="outline"
                          className="text-[10px] shrink-0 border-amber-500 text-amber-600 dark:text-amber-400"
                        >
                          Exists in DB
                        </Badge>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() => handleRemoveSerial(idx)}
                        aria-label={`Remove serial ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        <DialogFooter className="pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={handleSave} disabled={isCheckingConflicts}>
            Save Tracking Info
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

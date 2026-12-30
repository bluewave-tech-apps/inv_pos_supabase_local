/**
 * Manual Stock Adjustment Modal (React-Hook-Form + Zod)
 * Posts atomic STOCK_ADJUSTMENT via StockPostingEngine, generating immutable ledger entries.
 * Strictly excludes the Virtual Transit Warehouse and IN_TRANSIT status.
 */

import React, { useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal, Loader2, AlertTriangle } from 'lucide-react';
import { formatLocaleDate } from '@/lib/i18n/format';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { VirtualItemCombobox } from '../common/VirtualItemCombobox';
import { WarehouseLocationCombobox } from '../common/WarehouseLocationCombobox';
import {
  ManualStockAdjustmentFormSchema,
  type ManualStockAdjustmentFormInput,
} from '../../schemas/stock-posting.schema';
import {
  useItemBatchesQuery,
  usePostManualAdjustmentMutation,
} from '../../queries/useInventoryLedger';
import type { StockStatus } from '../../types/stock-balance.types';

interface WarehouseOption {
  id: string;
  name: string;
  warehouseCode: string;
}

interface ManualStockAdjustmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  warehouses: WarehouseOption[];
  canViewCost?: boolean;
}

const ADJUSTABLE_STATUSES: Array<Exclude<StockStatus, 'IN_TRANSIT'>> = [
  'AVAILABLE',
  'QUARANTINED',
  'DAMAGED',
  'EXPIRED',
  'BLOCKED',
];

export function ManualStockAdjustmentModal({
  open,
  onOpenChange,
  warehouses,
  canViewCost = false,
}: ManualStockAdjustmentModalProps) {
  const { t, i18n } = useTranslation();
  const mutation = usePostManualAdjustmentMutation();

  const translateAdjError = (field: 'warehouseId' | 'inventoryItemId' | 'quantity' | 'unitCost' | 'notes', msg?: string) => {
    if (!msg) return null;
    if (field === 'warehouseId') return t('stockBalance.ledger.manualAdjustment.validation.warehouseRequired', 'Please select a warehouse.');
    if (field === 'inventoryItemId') return t('stockBalance.ledger.manualAdjustment.validation.itemRequired', 'Please select an inventory item.');
    if (field === 'quantity') return t('stockBalance.ledger.manualAdjustment.validation.quantityPositive', 'Quantity must be greater than zero.');
    if (field === 'unitCost') return t('stockBalance.ledger.manualAdjustment.validation.unitCostInvalid', 'Unit cost must be numeric with up to 4 decimal places.');
    if (field === 'notes') return t('stockBalance.ledger.manualAdjustment.validation.notesRequired', 'Please enter audit notes for this adjustment (min 5 chars).');
    return msg;
  };

  // Filter out the Virtual Transit Warehouse from manual physical adjustments
  const physicalWarehouses = useMemo(
    () => warehouses.filter((w) => w.warehouseCode !== 'WH-TRANSIT-VIRTUAL'),
    [warehouses]
  );

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ManualStockAdjustmentFormInput>({
    resolver: zodResolver(ManualStockAdjustmentFormSchema),
    defaultValues: {
      warehouseId: '',
      inventoryItemId: '',
      locationId: null,
      batchId: null,
      stockStatus: 'AVAILABLE',
      direction: 'IN',
      quantity: '',
      unitCost: null,
      reasonCode: 'CYCLE_COUNT_CORRECTION',
      notes: '',
    },
  });

  const selectedWarehouseId = watch('warehouseId');
  const selectedItemId = watch('inventoryItemId');
  const { data: batches = [] } = useItemBatchesQuery(selectedItemId);

  const onSubmit = async (values: ManualStockAdjustmentFormInput) => {
    await mutation.mutateAsync({
      ...values,
      locationId: values.locationId || null,
      batchId: values.batchId || null,
      unitCost: values.unitCost || null,
    });
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !mutation.isPending) {
          reset();
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-[580px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-amber-500" />
            <span>{t('inventory.movementsPage.adjustmentModal.title', 'Record Manual Stock Adjustment')}</span>
          </DialogTitle>
          <DialogDescription>
            {t(
              'inventory.movementsPage.adjustmentModal.subtitle',
              'Post an atomic inventory adjustment through the Stock Posting Engine with mandatory audit justification.'
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
          {/* Warehouse & Stock Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="adj-warehouse">
                {t('inventory.movementsPage.adjustmentModal.warehouse', 'Physical Warehouse')} *
              </Label>
              <select
                id="adj-warehouse"
                className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
                {...register('warehouseId', {
                  onChange: () => setValue('locationId', null),
                })}
              >
                <option value="">
                  {t('inventory.movementsPage.adjustmentModal.selectWarehouse', 'Select warehouse...')}
                </option>
                {physicalWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.warehouseCode})
                  </option>
                ))}
              </select>
              {errors.warehouseId && (
                <p className="text-xs text-destructive">
                  {translateAdjError('warehouseId', errors.warehouseId.message)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-status">
                {t('inventory.movementsPage.adjustmentModal.stockStatus', 'Stock Status')} *
              </Label>
              <select
                id="adj-status"
                className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
                {...register('stockStatus')}
              >
                {ADJUSTABLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t(`stockBalance.statuses.${st}`, st)}
                  </option>
                ))}
              </select>
              {errors.stockStatus && (
                <p className="text-xs text-destructive">{errors.stockStatus.message}</p>
              )}
            </div>
          </div>

          {/* Inventory Item */}
          <div className="space-y-1.5">
            <Label>{t('inventory.movementsPage.adjustmentModal.item', 'Inventory Item')} *</Label>
            <Controller
              control={control}
              name="inventoryItemId"
              render={({ field }) => (
                <VirtualItemCombobox
                  value={field.value}
                  onChange={(val) => {
                    field.onChange(val);
                    setValue('batchId', null);
                  }}
                  error={Boolean(errors.inventoryItemId)}
                />
              )}
            />
            {errors.inventoryItemId && (
              <p className="text-xs text-destructive">
                {translateAdjError('inventoryItemId', errors.inventoryItemId.message)}
              </p>
            )}
          </div>

          {/* Bin Location & Optional Batch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t('inventory.movementsPage.adjustmentModal.location', 'Bin Location (Optional)')}</Label>
              <Controller
                control={control}
                name="locationId"
                render={({ field }) => (
                  <WarehouseLocationCombobox
                    warehouseId={selectedWarehouseId}
                    value={field.value ?? ''}
                    onChange={(val) => field.onChange(val || null)}
                    disabled={!selectedWarehouseId}
                  />
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-batch">
                {t('inventory.movementsPage.adjustmentModal.batch', 'Batch / Lot (Optional)')}
              </Label>
              <select
                id="adj-batch"
                className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
                disabled={!selectedItemId || batches.length === 0}
                {...register('batchId')}
              >
                <option value="">
                  {batches.length === 0
                    ? t('inventory.movementsPage.adjustmentModal.noBatches', 'No batch / general stock')
                    : t('inventory.movementsPage.adjustmentModal.selectBatch', 'General / Unspecified batch')}
                </option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchNumber}
                    {b.expiryDate
                      ? ` (${t('stockBalance.ledger.manualAdjustment.expiryPrefix', 'Exp:')} ${formatLocaleDate(b.expiryDate, i18n.language)})`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Direction, Quantity & Optional Unit Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="adj-direction">
                {t('inventory.movementsPage.adjustmentModal.direction', 'Direction')} *
              </Label>
              <select
                id="adj-direction"
                className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
                {...register('direction')}
              >
                <option value="IN">{t('inventory.movementsPage.adjustmentModal.increase', 'IN (+) Increase')}</option>
                <option value="OUT">{t('inventory.movementsPage.adjustmentModal.decrease', 'OUT (-) Decrease')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-quantity">
                {t('inventory.movementsPage.adjustmentModal.quantity', 'Quantity')} *
              </Label>
              <Input
                id="adj-quantity"
                placeholder="0.0000"
                className="font-mono"
                dir="ltr"
                {...register('quantity')}
              />
              {errors.quantity && (
                <p className="text-xs text-destructive">
                  {translateAdjError('quantity', errors.quantity.message)}
                </p>
              )}
            </div>

            {canViewCost && (
              <div className="space-y-1.5">
                <Label htmlFor="adj-unit-cost">
                  {t('inventory.movementsPage.adjustmentModal.unitCost', 'Unit Cost (Optional)')}
                </Label>
                <Input
                  id="adj-unit-cost"
                  placeholder="0.0000"
                  className="font-mono"
                  dir="ltr"
                  {...register('unitCost')}
                />
                {errors.unitCost && (
                  <p className="text-xs text-destructive">
                    {translateAdjError('unitCost', errors.unitCost.message)}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Reason Code & Justification Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="adj-reason">
              {t('inventory.movementsPage.adjustmentModal.reasonCode', 'Adjustment Reason')} *
            </Label>
            <select
              id="adj-reason"
              className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
              {...register('reasonCode')}
            >
              <option value="CYCLE_COUNT_CORRECTION">
                {t('stockBalance.adjustmentReasons.CYCLE_COUNT_CORRECTION', 'Cycle Count Correction')}
              </option>
              <option value="DAMAGED_STOCK">
                {t('stockBalance.adjustmentReasons.DAMAGED_STOCK', 'Damaged Stock Write-Off')}
              </option>
              <option value="SHRINKAGE_LOSS">
                {t('stockBalance.adjustmentReasons.SHRINKAGE_LOSS', 'Shrinkage / Unexplained Loss')}
              </option>
              <option value="EXPIRED_WRITE_OFF">
                {t('stockBalance.adjustmentReasons.EXPIRED_WRITE_OFF', 'Expired Stock Write-Off')}
              </option>
              <option value="FOUND_SURPLUS">
                {t('stockBalance.adjustmentReasons.FOUND_SURPLUS', 'Found Physical Surplus')}
              </option>
              <option value="QUALITY_QUARANTINE">
                {t('stockBalance.adjustmentReasons.QUALITY_QUARANTINE', 'Quality Inspection Hold')}
              </option>
              <option value="OTHER">
                {t('stockBalance.adjustmentReasons.OTHER', 'Other Authorized Adjustment')}
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adj-notes">
              {t('inventory.movementsPage.adjustmentModal.notes', 'Audit Justification Notes')} *
            </Label>
            <Textarea
              id="adj-notes"
              rows={2}
              placeholder={t(
                'inventory.movementsPage.adjustmentModal.notesPlaceholder',
                'Describe why this physical inventory adjustment is required (min 5 chars)...'
              )}
              {...register('notes')}
            />
            {errors.notes && (
              <p className="text-xs text-destructive">
                {translateAdjError('notes', errors.notes.message)}
              </p>
            )}
          </div>

          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {t(
                'inventory.movementsPage.adjustmentModal.immutabilityNotice',
                'Posted adjustments immediately update stock balances and append a permanent immutable entry to the perpetual ledger.'
              )}
            </span>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold"
            >
              {mutation.isPending && <Loader2 className="h-4 w-4 me-1.5 animate-spin" />}
              {t('inventory.movementsPage.adjustmentModal.submit', 'Post Adjustment')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

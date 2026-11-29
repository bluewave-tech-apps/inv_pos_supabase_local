import React, { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, Lock, AlertTriangle } from 'lucide-react'
import {
  useCreateWarehouse,
  useUpdateWarehouse,
  useWarehouseUsage,
} from '../queries/useWarehouses'
import type { WarehouseListItemDTO } from '../types/warehouse.types'
import { DELETED_WAREHOUSE_STATUS_CODE } from '../utils/warehouse-filters'

const warehouseFormSchema = z.object({
  branchId: z.string().min(1, 'Operating branch is required'),
  warehouseCode: z
    .string()
    .trim()
    .min(2, 'Warehouse code must be at least 2 characters')
    .max(30, 'Warehouse code cannot exceed 30 characters')
    .regex(/^[A-Z0-9_-]+$/, 'Only uppercase letters, numbers, hyphens, and underscores allowed'),
  name: z
    .string()
    .trim()
    .min(2, 'Warehouse name must be at least 2 characters')
    .max(150, 'Warehouse name cannot exceed 150 characters'),
  warehouseTypeId: z.coerce.number().int().positive('Warehouse type is required'),
  warehouseStatusId: z.coerce.number().int().positive('Operational status is required'),
  description: z.string().optional().nullable(),
  allowNegativeStock: z.boolean().default(false),
  isCentral: z.boolean().default(false),
})

type WarehouseFormValues = z.infer<typeof warehouseFormSchema>

interface WarehouseFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  warehouse?: WarehouseListItemDTO | null
  branches: Array<{ id: string; branchCode: string; name: string }>
  types: Array<{ id: number; code: string; name: string }>
  statuses: Array<{ id: number; code: string; name: string }>
  onSuccess?: () => void
}

export const WarehouseFormDialog: React.FC<WarehouseFormDialogProps> = ({
  open,
  onOpenChange,
  mode,
  warehouse,
  branches,
  types,
  statuses,
  onSuccess,
}) => {
  const { t } = useTranslation()
  const [serverError, setServerError] = useState<string | null>(null)

  const createMutation = useCreateWarehouse()
  const updateMutation = useUpdateWarehouse()
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const selectableStatuses = statuses.filter(
    (s) => s.code !== DELETED_WAREHOUSE_STATUS_CODE
  )

  const { data: usage } = useWarehouseUsage(
    warehouse?.id ?? null,
    open && mode === 'edit' && Boolean(warehouse?.id)
  )

  const isBranchLocked = mode === 'edit' && Boolean(usage?.isUsed)

  const form = useForm<WarehouseFormValues>({
    resolver: zodResolver(warehouseFormSchema),
    defaultValues: {
      branchId: '',
      warehouseCode: '',
      name: '',
      warehouseTypeId: 1,
      warehouseStatusId: 1,
      description: '',
      allowNegativeStock: false,
      isCentral: false,
    },
  })

  const watchedCode = form.watch('warehouseCode')
  const showCodeChangeWarning =
    mode === 'edit' &&
    Boolean(usage?.isUsed) &&
    Boolean(warehouse?.warehouseCode) &&
    watchedCode.trim().toUpperCase() !== warehouse?.warehouseCode

  useEffect(() => {
    if (!open) return
    setServerError(null)

    if (mode === 'edit' && warehouse) {
      form.reset({
        branchId: warehouse.branchId,
        warehouseCode: warehouse.warehouseCode,
        name: warehouse.name,
        warehouseTypeId: warehouse.warehouseTypeId,
        warehouseStatusId: warehouse.warehouseStatusId,
        description: warehouse.description ?? '',
        allowNegativeStock: warehouse.allowNegativeStock,
        isCentral: warehouse.isCentral,
      })
    } else {
      const activeDefaultStatus =
        selectableStatuses.find((s) => s.code === 'ACTIVE') ?? selectableStatuses[0]
      form.reset({
        branchId: branches[0]?.id ? String(branches[0].id) : '',
        warehouseCode: '',
        name: '',
        warehouseTypeId: types[0]?.id ?? 1,
        warehouseStatusId: activeDefaultStatus?.id ?? 1,
        description: '',
        allowNegativeStock: false,
        isCentral: false,
      })
    }
  }, [open, mode, warehouse, branches.length, types.length, selectableStatuses.length])

  const onSubmit = async (values: WarehouseFormValues) => {
    setServerError(null)
    try {
      if (mode === 'edit' && warehouse) {
        await updateMutation.mutateAsync({
          warehouseId: warehouse.id,
          branchId: isBranchLocked ? warehouse.branchId : values.branchId,
          warehouseCode: values.warehouseCode.trim().toUpperCase(),
          name: values.name.trim(),
          warehouseTypeId: Number(values.warehouseTypeId),
          warehouseStatusId: Number(values.warehouseStatusId),
          description: values.description ? values.description.trim() : null,
          allowNegativeStock: values.allowNegativeStock,
          isCentral: values.isCentral,
        })
      } else {
        await createMutation.mutateAsync({
          branchId: values.branchId,
          warehouseCode: values.warehouseCode.trim().toUpperCase(),
          name: values.name.trim(),
          warehouseTypeId: Number(values.warehouseTypeId),
          warehouseStatusId: Number(values.warehouseStatusId),
          description: values.description ? values.description.trim() : null,
          allowNegativeStock: values.allowNegativeStock,
          isCentral: values.isCentral,
        })
      }
      onOpenChange(false)
      onSuccess?.()
    } catch (err: any) {
      setServerError(
        err?.message ||
          (mode === 'edit'
            ? t('lookups.pages.warehouses.errorUpdate', 'Failed to update warehouse')
            : t('lookups.pages.warehouses.errorCreate', 'Failed to create warehouse'))
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {mode === 'edit'
                ? t('lookups.pages.warehouses.editDialogTitle', 'Edit Warehouse')
                : t('lookups.pages.warehouses.dialogTitle', 'Create Warehouse')}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'edit'
                ? t(
                    'lookups.pages.warehouses.editDialogDesc',
                    'Update warehouse facility configuration, operational status, and stock policies.'
                  )
                : t(
                    'lookups.pages.warehouses.dialogDesc',
                    'Establish a physical facility belonging strictly to an enterprise branch.'
                  )}
            </DialogDescription>
          </DialogHeader>

          <div className="py-1 space-y-3.5 text-xs sm:text-sm">
            {serverError && (
              <div className="p-2.5 text-xs text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
                {serverError}
              </div>
            )}

            {showCodeChangeWarning && (
              <div className="flex items-start gap-2 p-2.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                <span>
                  {t(
                    'lookups.pages.warehouses.codeChangeWarning',
                    'Warning: This warehouse already has operational references. Changing the Warehouse Code may affect printed labels and external integrations.'
                  )}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('lookups.pages.warehouses.operatingBranch', 'Operating Branch')}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  {isBranchLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      <Lock className="h-3 w-3" />
                      {t('lookups.pages.warehouses.branchLockedBadge', 'Locked (In Use)')}
                    </span>
                  )}
                </div>
                <select
                  {...form.register('branchId')}
                  disabled={isBranchLocked}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.branchCode})
                    </option>
                  ))}
                </select>
                {isBranchLocked && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {t(
                      'lookups.pages.warehouses.branchLockedHint',
                      'Operating branch cannot be reassigned after the warehouse has recorded transactions, stock, or topology.'
                    )}
                  </p>
                )}
                {form.formState.errors.branchId && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {form.formState.errors.branchId.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('lookups.pages.warehouses.warehouseCode', 'Warehouse Code')}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder={t('lookups.pages.warehouses.placeholderCode', 'e.g. WH-EAST-01')}
                  {...form.register('warehouseCode', {
                    onChange: (e) => {
                      form.setValue('warehouseCode', String(e.target.value).toUpperCase(), {
                        shouldValidate: true,
                      })
                    },
                  })}
                  className="font-mono text-xs uppercase"
                />
                {form.formState.errors.warehouseCode && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {form.formState.errors.warehouseCode.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('lookups.pages.warehouses.warehouseName', 'Warehouse Name')}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder={t(
                    'lookups.pages.warehouses.placeholderName',
                    'e.g. Eastern Region Automated Hub'
                  )}
                  {...form.register('name')}
                  className="text-xs"
                />
                {form.formState.errors.name && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {form.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('lookups.pages.warehouses.warehouseType', 'Warehouse Type')}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <select
                  {...form.register('warehouseTypeId')}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
                >
                  {types.map((tItem) => (
                    <option key={tItem.id} value={tItem.id}>
                      {tItem.name} ({tItem.code})
                    </option>
                  ))}
                </select>
                {form.formState.errors.warehouseTypeId && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {form.formState.errors.warehouseTypeId.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {mode === 'edit'
                    ? t('lookups.pages.warehouses.operationalStatus', 'Operational Status')
                    : t('lookups.pages.warehouses.initialStatus', 'Initial Operational Status')}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <select
                  {...form.register('warehouseStatusId')}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
                >
                  {selectableStatuses.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
                {form.formState.errors.warehouseStatusId && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {form.formState.errors.warehouseStatusId.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('common.description', 'Description')}
                </label>
                <Input
                  type="text"
                  placeholder={t(
                    'lookups.pages.warehouses.placeholderDesc',
                    'Facility address notes, total capacity, square footage...'
                  )}
                  {...form.register('description')}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...form.register('allowNegativeStock')}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  {t(
                    'lookups.pages.warehouses.allowNegativeDesc',
                    'Allow negative inventory balance (Disable strict on-hand stock validation)'
                  )}
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...form.register('isCentral')}
                  className="rounded border-slate-300 text-indigo-500 focus:ring-indigo-400"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  {t(
                    'lookups.pages.warehouses.isCentralDesc',
                    'Designate as Central Distribution Hub (Eligible for multi-branch service routing)'
                  )}
                </span>
              </label>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="text-xs"
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs gap-1.5 shadow-sm"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {mode === 'edit'
                  ? t('lookups.pages.warehouses.saveChangesLabel', 'Save Changes')
                  : t('lookups.pages.warehouses.submitLabel', 'Create Warehouse')}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

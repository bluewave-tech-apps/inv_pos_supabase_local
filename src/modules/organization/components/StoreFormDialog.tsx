/**
 * Create/Edit Store Modal Dialog
 * Feature: 005-store-warehouse-assignment
 */

import React, { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CreateStoreSchema } from '../schemas/store.schema'
import type { CreateStoreInput, StoreSummaryDTO } from '../types/store.types'

export interface StoreFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  store?: StoreSummaryDTO | null
  branches: Array<{ id: string; branchCode: string; name: string }>
  currencies: Array<{ id: number; code: string; name: string }>
  onSubmit: (data: CreateStoreInput) => Promise<void>
}

export const StoreFormDialog: React.FC<StoreFormDialogProps> = ({
  open,
  onOpenChange,
  store,
  branches,
  currencies,
  onSubmit,
}) => {
  const { t } = useTranslation('stores')
  const isEditing = Boolean(store)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateStoreInput>({
    resolver: zodResolver(CreateStoreSchema),
    defaultValues: {
      branchId: '',
      storeCode: '',
      name: '',
      storeType: 'RETAIL',
      currencyId: currencies[0]?.id || 1,
      phone: '',
      email: '',
      description: '',
      allowPosSales: true,
      allowOnlineOrders: false,
      allowReturns: true,
      allowNegativeStock: false,
      isDefault: false,
      isActive: true,
    },
  })

  useEffect(() => {
    if (store) {
      reset({
        branchId: store.branchId,
        storeCode: store.storeCode,
        name: store.name,
        storeType: store.storeType,
        currencyId: store.currencyId,
        phone: store.phone || '',
        email: store.email || '',
        description: store.description || '',
        allowPosSales: store.allowPosSales,
        allowOnlineOrders: store.allowOnlineOrders,
        allowReturns: store.allowReturns,
        allowNegativeStock: store.allowNegativeStock,
        isDefault: store.isDefault,
        isActive: store.isActive,
      })
    } else {
      reset({
        branchId: branches[0]?.id || '',
        storeCode: '',
        name: '',
        storeType: 'RETAIL',
        currencyId: currencies[0]?.id || 1,
        phone: '',
        email: '',
        description: '',
        allowPosSales: true,
        allowOnlineOrders: false,
        allowReturns: true,
        allowNegativeStock: false,
        isDefault: false,
        isActive: true,
      })
    }
  }, [store, branches, currencies, reset, open])

  const onFormSubmit = async (values: CreateStoreInput) => {
    try {
      await onSubmit(values)
      onOpenChange(false)
    } catch {
      // Error handled by caller
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? t('form.editTitle', { name: store?.name })
              : t('form.createTitle')}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4 py-2">
          {/* Branch & Store Code */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('fields.branch')} *
              </label>
              <select
                disabled={isEditing}
                {...register('branchId')}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm disabled:opacity-50"
              >
                <option value="">{t('form.selectBranch')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.branchCode} - {b.name}
                  </option>
                ))}
              </select>
              {errors.branchId && (
                <p className="text-red-500 text-xs mt-1">{errors.branchId.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('fields.storeCode')} *
              </label>
              <Input
                disabled={isEditing}
                placeholder={t('form.placeholderCode')}
                {...register('storeCode')}
                className="font-mono text-sm"
              />
              {errors.storeCode && (
                <p className="text-red-500 text-xs mt-1">{errors.storeCode.message}</p>
              )}
            </div>
          </div>

          {/* Name & Type */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('fields.storeName')} *
              </label>
              <Input placeholder={t('form.placeholderName')} {...register('name')} />
              {errors.name && (
                <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('form.storeTypeLabel')} *
              </label>
              <select
                {...register('storeType')}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
              >
                <option value="RETAIL">{t('form.typeRetail')}</option>
                <option value="ONLINE">{t('form.typeOnline')}</option>
                <option value="WHOLESALE">{t('form.typeWholesale')}</option>
              </select>
            </div>
          </div>

          {/* Currency, Phone, Email */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('form.operatingCurrency')} *
              </label>
              <select
                {...register('currencyId')}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
              >
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('fields.phone')}
              </label>
              <Input placeholder={t('form.placeholderPhone')} {...register('phone')} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('form.storeEmail')}
              </label>
              <Input placeholder={t('form.placeholderEmail')} type="email" {...register('email')} />
              {errors.email && (
                <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {t('fields.description')}
            </label>
            <textarea
              rows={2}
              placeholder={t('form.placeholderDescription')}
              {...register('description')}
              className="w-full p-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
            />
          </div>

          {/* Operational Policy Toggles */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-800/50 space-y-2">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              {t('form.governanceSection')}
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowPosSales')}
                  className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{t('form.togglePosSales')}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowOnlineOrders')}
                  className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500"
                />
                <span>{t('form.toggleOnlineOrders')}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowReturns')}
                  className="rounded border-zinc-300 text-amber-600 focus:ring-ring"
                />
                <span>{t('form.toggleReturns')}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowNegativeStock')}
                  className="rounded border-zinc-300 text-red-600 focus:ring-red-500"
                />
                <span className="text-red-700 dark:text-red-400 font-medium">
                  {t('form.toggleNegativeStock')}
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none col-span-full">
                <input
                  type="checkbox"
                  {...register('isDefault')}
                  className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-medium text-emerald-800 dark:text-emerald-300">
                  {t('form.toggleDefault')}
                </span>
              </label>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {t('form.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? t('form.saving')
                : isEditing
                ? t('form.updateProfile')
                : t('form.createStore')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


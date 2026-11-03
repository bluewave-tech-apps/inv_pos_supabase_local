/**
 * Create/Edit Store Modal Dialog
 * Feature: 005-store-warehouse-assignment
 */

import React, { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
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
            {isEditing ? `Edit Store: ${store?.name}` : 'Create New Operating Store'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4 py-2">
          {/* Branch & Store Code */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Operating Branch *
              </label>
              <select
                disabled={isEditing}
                {...register('branchId')}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm disabled:opacity-50"
              >
                <option value="">Select Branch</option>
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
                Store Code *
              </label>
              <Input
                disabled={isEditing}
                placeholder="e.g. STR-CAIRO-01"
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
                Store Name *
              </label>
              <Input placeholder="Downtown Retail Store" {...register('name')} />
              {errors.name && (
                <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Store Type *
              </label>
              <select
                {...register('storeType')}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
              >
                <option value="RETAIL">Retail Storefront</option>
                <option value="ONLINE">Online Store</option>
                <option value="WHOLESALE">Wholesale Showroom</option>
              </select>
            </div>
          </div>

          {/* Currency, Phone, Email */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Operating Currency *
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
                Phone Number
              </label>
              <Input placeholder="+201000000000" {...register('phone')} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Store Email
              </label>
              <Input placeholder="store@example.com" type="email" {...register('email')} />
              {errors.email && (
                <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              placeholder="Store location description, operating schedule, or regional notes..."
              {...register('description')}
              className="w-full p-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
            />
          </div>

          {/* Operational Policy Toggles */}
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50 dark:bg-zinc-800/50 space-y-2">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Operational Governance & Capabilities
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowPosSales')}
                  className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Allow POS Terminal Checkout</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowOnlineOrders')}
                  className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500"
                />
                <span>Allow Online / E-commerce Orders</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowReturns')}
                  className="rounded border-zinc-300 text-amber-600 focus:ring-amber-500"
                />
                <span>Allow Customer Returns Receipt</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  {...register('allowNegativeStock')}
                  className="rounded border-zinc-300 text-red-600 focus:ring-red-500"
                />
                <span className="text-red-700 dark:text-red-400 font-medium">
                  Allow Negative Stock Sales
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none col-span-full">
                <input
                  type="checkbox"
                  {...register('isDefault')}
                  className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-medium text-emerald-800 dark:text-emerald-300">
                  Set as Primary Default Store for Branch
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
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : isEditing
                ? 'Update Store Profile'
                : 'Create Store'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


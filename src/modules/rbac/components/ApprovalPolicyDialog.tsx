/**
 * Approval Policy Creation Dialog Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/ApprovalPolicyDialog
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  FileCheck2,
  Plus,
  Loader2,
  AlertCircle,
  Building,
  Warehouse,
  ShieldCheck,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  createApprovalPolicySchema,
  standardDocumentTypes,
  type CreateApprovalPolicyInput,
} from '../schemas/approval.schema'
import type { PermissionEntity } from '../types/rbac.types'

interface TargetOption {
  id: string
  name: string
  branchId?: string | null
}

interface ApprovalPolicyDialogProps {
  permissions: PermissionEntity[]
  branches?: TargetOption[]
  warehouses?: TargetOption[]
  onSubmitPolicy: (data: CreateApprovalPolicyInput) => Promise<boolean>
}

export function ApprovalPolicyDialog({
  permissions,
  branches = [],
  warehouses = [],
  onSubmitPolicy,
}: ApprovalPolicyDialogProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateApprovalPolicyInput>({
    resolver: zodResolver(createApprovalPolicySchema) as any,
    defaultValues: {
      documentType: 'PURCHASE_ORDER',
      name: '',
      description: '',
      minAmount: null,
      maxAmount: null,
      minQuantity: null,
      maxQuantity: null,
      branchId: '',
      warehouseId: '',
      approvalLevel: 1,
      requiredPermissionKey: 'purchasing.orders.approve',
      allowSelfApproval: false,
    },
  })

  const allowSelf = watch('allowSelfApproval')

  const onFormSubmit = async (data: CreateApprovalPolicyInput) => {
    setServerError(null)
    try {
      const payload: CreateApprovalPolicyInput = {
        ...data,
        minAmount: data.minAmount ? Number(data.minAmount) : null,
        maxAmount: data.maxAmount ? Number(data.maxAmount) : null,
        minQuantity: data.minQuantity ? Number(data.minQuantity) : null,
        maxQuantity: data.maxQuantity ? Number(data.maxQuantity) : null,
        branchId: data.branchId ? data.branchId : null,
        warehouseId: data.warehouseId ? data.warehouseId : null,
        approvalLevel: Number(data.approvalLevel) || 1,
      }

      const success = await onSubmitPolicy(payload)
      if (success) {
        reset()
        setIsOpen(false)
      } else {
        setServerError('Failed to create approval policy. Please verify inputs.')
      }
    } catch (err: any) {
      setServerError(err.message || 'An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-2 text-xs h-9">
          <Plus className="h-3.5 w-3.5" />
          {t('security.approvalPolicies.newPolicy')}
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl bg-card border-border text-foreground p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <FileCheck2 className="h-5 w-5" />
            <DialogTitle className="text-lg font-bold text-foreground">
              {t('security.approvalPolicies.dialogTitle')}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            {t('security.approvalPolicies.dialogDesc')}
          </DialogDescription>
        </DialogHeader>

        {serverError && (
          <div className="flex items-center gap-2 p-3 text-xs bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4 pt-2">
          {/* Document Type & Approval Level */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">
                {t('security.approvalPolicies.colPolicyDoc')} <span className="text-rose-400">*</span>
              </label>
              <select
                {...register('documentType')}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary font-medium"
              >
                {standardDocumentTypes.map((dt) => (
                  <option key={dt.value} value={dt.value}>
                    {dt.label}
                  </option>
                ))}
              </select>
              {errors.documentType && (
                <p className="text-[11px] text-rose-400">{errors.documentType.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">
                {t('security.approvalPolicies.approvalLevel')} <span className="text-rose-400">*</span>
              </label>
              <Input
                type="number"
                min={1}
                max={5}
                {...register('approvalLevel', { valueAsNumber: true })}
                className="border-border bg-card text-foreground text-xs h-9"
              />
              {errors.approvalLevel && (
                <p className="text-[11px] text-rose-400">{errors.approvalLevel.message}</p>
              )}
            </div>
          </div>

          {/* Policy Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">
              {t('security.approvalPolicies.policyDisplayName')} <span className="text-rose-400">*</span>
            </label>
            <Input
              placeholder={t('security.approvalPolicies.policyNamePlaceholder')}
              {...register('name')}
              className="border-border bg-card text-foreground text-xs h-9"
            />
            {errors.name && (
              <p className="text-[11px] text-rose-400">{errors.name.message}</p>
            )}
          </div>

          {/* Monetary Thresholds */}
          <div className="p-3 rounded-lg border border-border bg-card/60 space-y-3">
            <span className="text-xs font-bold text-amber-400 block">{t('security.approvalPolicies.monetarySection')}</span>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">{t('security.approvalPolicies.minAmount')}</label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  {...register('minAmount', { valueAsNumber: true })}
                  className="border-border bg-card text-foreground text-xs h-8"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">{t('security.approvalPolicies.maxAmount')}</label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder={t('security.approvalPolicies.unlimited')}
                  {...register('maxAmount', { valueAsNumber: true })}
                  className="border-border bg-card text-foreground text-xs h-8"
                />
              </div>
            </div>
            {errors.maxAmount && (
              <p className="text-[11px] text-rose-400">{errors.maxAmount.message}</p>
            )}
          </div>

          {/* Facility Scopes (Optional) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">{t('security.approvalPolicies.branchOptional')}</label>
              <select
                {...register('branchId')}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                <option value="">{t('security.approvalPolicies.allBranches')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">{t('security.approvalPolicies.warehouseOptional')}</label>
              <select
                {...register('warehouseId')}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
              >
                <option value="">{t('security.approvalPolicies.allWarehouses')}</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Required Permission Key */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">
              {t('security.approvalPolicies.selectRequiredPerm')} <span className="text-rose-400">*</span>
            </label>
            <select
              {...register('requiredPermissionKey')}
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary font-mono"
            >
              <option value="">{t('security.approvalPolicies.selectPermPlaceholder')}</option>
              {permissions.map((p) => (
                <option key={p.id} value={p.key}>
                  {p.key} ({p.displayName})
                </option>
              ))}
            </select>
            {errors.requiredPermissionKey && (
              <p className="text-[11px] text-rose-400">{errors.requiredPermissionKey.message}</p>
            )}
          </div>

          {/* Segregation of Duties: Anti-Self-Approval Switch */}
          <div className="p-3.5 rounded-lg border border-border bg-card/80 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                {t('security.approvalPolicies.antiSelfTitle')}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t('security.approvalPolicies.antiSelfDesc')}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={!allowSelf}
                onChange={(e) => setValue('allowSelfApproval', !e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-secondary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">
              {t('security.approvalPolicies.descriptionOptional')}
            </label>
            <textarea
              rows={2}
              placeholder={t('security.approvalPolicies.descPlaceholder')}
              {...register('description')}
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-slate-500 focus:outline-none focus:border-primary"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsOpen(false)}
              disabled={isSubmitting}
              className="border-border bg-transparent text-foreground/85 hover:bg-secondary/80 text-xs"
            >
              {t('common.actions.cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-xs gap-1.5"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('security.approvalPolicies.savePolicy')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}


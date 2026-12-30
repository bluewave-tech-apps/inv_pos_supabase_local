/**
 * Permission Override Creation Dialog Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/PermissionOverrideDialog
 */

import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ShieldAlert,
  ShieldCheck,
  Plus,
  Loader2,
  Building,
  Warehouse,
  Globe,
  AlertCircle,
  Search,
  Check,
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
import { DatePicker } from '@/components/ui/date-picker'
import {
  createPermissionOverrideSchema,
  type CreatePermissionOverrideInput,
} from '../schemas/override.schema'
import type { PermissionEntity, ScopeType } from '../types/rbac.types'
import type { EmployeeListItem } from '@/modules/employees/types/employee.types'

interface TargetOption {
  id: string
  name: string
  branchId?: string | null
}

interface PermissionOverrideDialogProps {
  defaultEmployeeId?: string
  trigger?: React.ReactNode
  permissions: PermissionEntity[]
  employees: EmployeeListItem[]
  branches?: TargetOption[]
  warehouses?: TargetOption[]
  onSubmitOverride: (data: CreatePermissionOverrideInput) => Promise<boolean>
}

export function PermissionOverrideDialog({
  permissions,
  employees,
  branches = [],
  warehouses = [],
  defaultEmployeeId,
  trigger,
  onSubmitOverride,
}: PermissionOverrideDialogProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [permSearch, setPermSearch] = useState('')

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreatePermissionOverrideInput>({
    resolver: zodResolver(createPermissionOverrideSchema) as any,
    defaultValues: {
      employeeId: defaultEmployeeId || '',
      permissionId: '',
      effect: 'DENY',
      scopeType: 'COMPANY',
      branchId: '',
      warehouseId: '',
      reason: '',
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: '',
    },
  })

  const currentEffect = watch('effect')
  const currentScope = watch('scopeType')
  const currentPermissionId = watch('permissionId')

  const filteredPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase()
    if (!q) return permissions
    return permissions.filter(
      (p) =>
        p.key.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q) ||
        (p.module?.name || '').toLowerCase().includes(q) ||
        (p.module?.key || '').toLowerCase().includes(q)
    )
  }, [permissions, permSearch])

  const selectedPermission = useMemo(
    () => permissions.find((p) => p.id === currentPermissionId),
    [permissions, currentPermissionId]
  )

  const onFormSubmit = async (data: CreatePermissionOverrideInput) => {
    setServerError(null)
    try {
      const payload: CreatePermissionOverrideInput = {
        ...data,
        effectiveTo: data.effectiveTo ? data.effectiveTo : null,
        branchId: data.scopeType === 'BRANCH' ? data.branchId : null,
        warehouseId: data.scopeType === 'WAREHOUSE' ? data.warehouseId : null,
      }

      const success = await onSubmitOverride(payload)
      if (success) {
        reset()
        setIsOpen(false)
      } else {
        setServerError('Failed to create permission override. Please review the inputs.')
      }
    } catch (err: any) {
      setServerError(err.message || 'An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-2 text-xs h-9">
            <Plus className="h-3.5 w-3.5" />
            {t('security.overrides.addOverride')}
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl bg-card border-border text-foreground p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <ShieldAlert className="h-5 w-5" />
            <DialogTitle className="text-lg font-bold text-foreground">
              {t('security.overrides.dialogTitle')}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            {t('security.overrides.dialogDesc')}
          </DialogDescription>
        </DialogHeader>

        {serverError && (
          <div className="flex items-center gap-2 p-3 text-xs bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4 pt-2">
          {/* Employee Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">
              {t('security.overrides.selectEmployee')} <span className="text-rose-400">*</span>
            </label>
            <select
              {...register('employeeId')}
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary"
            >
              <option value="">{t('security.overrides.chooseEmployeePlaceholder')}</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName} ({emp.email}) - {emp.departmentName || 'No Dept'}
                </option>
              ))}
            </select>
            {errors.employeeId && (
              <p className="text-[11px] text-rose-400">{errors.employeeId.message}</p>
            )}
          </div>

          {/* Effect Selector (DENY vs GRANT) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">
              {t('security.overrides.overrideEffect')} <span className="text-rose-400">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setValue('effect', 'DENY')}
                className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-bold transition-all ${
                  currentEffect === 'DENY'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-sm shadow-rose-950'
                    : 'bg-card border-border text-muted-foreground hover:text-white'
                }`}
              >
                <ShieldAlert className="h-4 w-4" />
                {t('security.overrides.denyRevoke')}
              </button>

              <button
                type="button"
                onClick={() => setValue('effect', 'GRANT')}
                className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-bold transition-all ${
                  currentEffect === 'GRANT'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-sm shadow-emerald-950'
                    : 'bg-card border-border text-muted-foreground hover:text-white'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                {t('security.overrides.grantElevate')}
              </button>
            </div>
          </div>

          {/* Target Permission (Searchable Picker) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground/85">
                {t('security.overrides.targetPermission')} <span className="text-rose-400">*</span>
              </label>
              <span className="font-mono text-[10px] text-muted-foreground">
                {filteredPermissions.length} / {permissions.length}
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={permSearch}
                onChange={(e) => setPermSearch(e.target.value)}
                placeholder={t(
                  'security.userProfile.searchPermissionPlaceholder',
                  'Search permission by key, name, or module...'
                )}
                className="pl-8 h-8 text-xs border-border bg-card text-foreground placeholder:text-slate-500"
              />
            </div>
            {selectedPermission && (
              <div className="flex items-center justify-between rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px]">
                <span className="font-mono text-amber-300 truncate">
                  {selectedPermission.key} — {selectedPermission.displayName}
                </span>
                <span className="ml-2 shrink-0 rounded bg-card px-1.5 py-0.5 font-mono text-[9px] text-foreground/85">
                  {selectedPermission.sensitivity}
                </span>
              </div>
            )}
            <div className="max-h-44 overflow-y-auto rounded-md border border-border bg-card divide-y divide-slate-800/70">
              {filteredPermissions.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-muted-foreground">
                  {t('security.userProfile.noMatchingPerms')}
                </div>
              ) : (
                filteredPermissions.slice(0, 120).map((p) => {
                  const isSelected = p.id === currentPermissionId
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setValue('permissionId', p.id, { shouldValidate: true })
                      }
                      className={`w-full text-left px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-amber-500/20 text-white'
                          : 'hover:bg-secondary/80 text-foreground/85'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-[11px] text-foreground truncate">
                            {p.key}
                          </code>
                          {p.module?.key && (
                            <span className="rounded bg-secondary px-1 py-0.2 font-mono text-[9px] text-muted-foreground">
                              {p.module.key}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {p.displayName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[9px] text-foreground/85">
                          {p.sensitivity}
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 text-amber-400" />}
                      </div>
                    </button>
                  )
                })
              )}
            </div>
            {errors.permissionId && (
              <p className="text-[11px] text-rose-400">{errors.permissionId.message}</p>
            )}
          </div>

          {/* Operational Scope */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">{t('security.overrides.operationalScope')}</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setValue('scopeType', 'COMPANY')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
                  currentScope === 'COMPANY'
                    ? 'bg-purple-500/20 border-purple-500 text-purple-300'
                    : 'bg-card border-border text-muted-foreground hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                {t('security.overrides.company')}
              </button>

              <button
                type="button"
                onClick={() => setValue('scopeType', 'BRANCH')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
                  currentScope === 'BRANCH'
                    ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                    : 'bg-card border-border text-muted-foreground hover:text-white'
                }`}
              >
                <Building className="h-3.5 w-3.5" />
                {t('security.overrides.branch')}
              </button>

              <button
                type="button"
                onClick={() => setValue('scopeType', 'WAREHOUSE')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
                  currentScope === 'WAREHOUSE'
                    ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                    : 'bg-card border-border text-muted-foreground hover:text-white'
                }`}
              >
                <Warehouse className="h-3.5 w-3.5" />
                {t('security.overrides.warehouse')}
              </button>
            </div>
          </div>

          {/* Conditional Branch Selector */}
          {currentScope === 'BRANCH' && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-blue-400">
                {t('security.overrides.targetBranch')} <span className="text-rose-400">*</span>
              </label>
              <select
                {...register('branchId')}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-blue-400"
              >
                <option value="">{t('security.overrides.chooseBranchPlaceholder')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {errors.branchId && (
                <p className="text-[11px] text-rose-400">{errors.branchId.message}</p>
              )}
            </div>
          )}

          {/* Conditional Warehouse Selector */}
          {currentScope === 'WAREHOUSE' && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-cyan-400">
                {t('security.overrides.targetWarehouse')} <span className="text-rose-400">*</span>
              </label>
              <select
                {...register('warehouseId')}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-cyan-400"
              >
                <option value="">{t('security.overrides.chooseWarehousePlaceholder')}</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              {errors.warehouseId && (
                <p className="text-[11px] text-rose-400">{errors.warehouseId.message}</p>
              )}
            </div>
          )}

          {/* Validity Period */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">{t('security.overrides.effectiveFrom')}</label>
              <DatePicker
                value={watch('effectiveFrom')}
                onChange={(val) => setValue('effectiveFrom', val, { shouldValidate: true })}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">
                {t('security.overrides.effectiveUntil')} <span className="text-muted-foreground font-normal">({t('security.overrides.optional')})</span>
              </label>
              <DatePicker
                value={watch('effectiveTo')}
                onChange={(val) => setValue('effectiveTo', val, { shouldValidate: true })}
                allowClear
                className="h-9 text-xs"
              />
              {errors.effectiveTo && (
                <p className="text-[11px] text-rose-400">{errors.effectiveTo.message}</p>
              )}
            </div>
          </div>

          {/* Business Justification */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground/85">
              {t('security.overrides.reasonLabel')} <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={3}
              placeholder={t('security.overrides.reasonPlaceholderDetailed')}
              {...register('reason')}
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-slate-500 focus:outline-none focus:border-primary"
            />
            {errors.reason && (
              <p className="text-[11px] text-rose-400">{errors.reason.message}</p>
            )}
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
              {t('security.overrides.saveOverride')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

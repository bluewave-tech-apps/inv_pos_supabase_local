/**
 * Permission Override Creation Dialog Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/PermissionOverrideDialog
 */

import React, { useState } from 'react'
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
  const [isOpen, setIsOpen] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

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
          <Button className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold gap-2 text-xs h-9">
            <Plus className="h-3.5 w-3.5" />
            Add User Override
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl bg-[#111622] border-slate-800 text-white p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <ShieldAlert className="h-5 w-5" />
            <DialogTitle className="text-lg font-bold text-white">
              Create User Permission Override
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-400">
            Explicitly grant or strictly deny an individual permission for a specific employee.
            DENY overrides take strict precedence over any role grants.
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
            <label className="text-xs font-semibold text-slate-300">
              Select Employee <span className="text-rose-400">*</span>
            </label>
            <select
              {...register('employeeId')}
              className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            >
              <option value="">-- Choose employee --</option>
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
            <label className="text-xs font-semibold text-slate-300">
              Override Effect <span className="text-rose-400">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setValue('effect', 'DENY')}
                className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-bold transition-all ${
                  currentEffect === 'DENY'
                    ? 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-sm shadow-rose-950'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <ShieldAlert className="h-4 w-4" />
                EXPLICIT DENY (Revoke)
              </button>

              <button
                type="button"
                onClick={() => setValue('effect', 'GRANT')}
                className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-bold transition-all ${
                  currentEffect === 'GRANT'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 shadow-sm shadow-emerald-950'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                EXPLICIT GRANT (Elevate)
              </button>
            </div>
          </div>

          {/* Target Permission */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">
              Target Permission <span className="text-rose-400">*</span>
            </label>
            <select
              {...register('permissionId')}
              className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
            >
              <option value="">-- Choose permission to override --</option>
              {permissions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} ({p.displayName}) [{p.sensitivity}]
                </option>
              ))}
            </select>
            {errors.permissionId && (
              <p className="text-[11px] text-rose-400">{errors.permissionId.message}</p>
            )}
          </div>

          {/* Operational Scope */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Operational Scope</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setValue('scopeType', 'COMPANY')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
                  currentScope === 'COMPANY'
                    ? 'bg-purple-500/20 border-purple-500 text-purple-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Company
              </button>

              <button
                type="button"
                onClick={() => setValue('scopeType', 'BRANCH')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
                  currentScope === 'BRANCH'
                    ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Building className="h-3.5 w-3.5" />
                Branch
              </button>

              <button
                type="button"
                onClick={() => setValue('scopeType', 'WAREHOUSE')}
                className={`flex items-center justify-center gap-1.5 p-2 rounded-lg border text-xs font-medium transition-all ${
                  currentScope === 'WAREHOUSE'
                    ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Warehouse className="h-3.5 w-3.5" />
                Warehouse
              </button>
            </div>
          </div>

          {/* Conditional Branch Selector */}
          {currentScope === 'BRANCH' && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-blue-400">
                Target Branch <span className="text-rose-400">*</span>
              </label>
              <select
                {...register('branchId')}
                className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-400"
              >
                <option value="">-- Choose branch target --</option>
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
                Target Warehouse <span className="text-rose-400">*</span>
              </label>
              <select
                {...register('warehouseId')}
                className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="">-- Choose warehouse target --</option>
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
              <label className="text-xs font-semibold text-slate-300">Effective From</label>
              <Input
                type="date"
                {...register('effectiveFrom')}
                className="border-slate-800 bg-slate-900 text-white text-xs h-9"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Effective Until <span className="text-slate-500 font-normal">(Optional)</span>
              </label>
              <Input
                type="date"
                {...register('effectiveTo')}
                className="border-slate-800 bg-slate-900 text-white text-xs h-9"
              />
              {errors.effectiveTo && (
                <p className="text-[11px] text-rose-400">{errors.effectiveTo.message}</p>
              )}
            </div>
          </div>

          {/* Business Justification */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">
              Documented Business Reason <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={3}
              placeholder="Detailed reason for this individual override (e.g. Temporary emergency inventory auditor, Specific branch restriction)..."
              {...register('reason')}
              className="w-full rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            {errors.reason && (
              <p className="text-[11px] text-rose-400">{errors.reason.message}</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsOpen(false)}
              disabled={isSubmitting}
              className="border-slate-800 bg-transparent text-slate-300 hover:bg-slate-800 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs gap-1.5"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Override
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

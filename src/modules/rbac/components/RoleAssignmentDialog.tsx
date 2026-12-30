/**
 * Role Assignment Dialog Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/RoleAssignmentDialog
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Shield,
  Building2,
  Warehouse as WarehouseIcon,
  Globe,
  Loader2,
  AlertCircle,
  Plus,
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
  createRoleAssignmentSchema,
  type CreateRoleAssignmentInput,
} from '../schemas/assignment.schema'
import type { RoleEntity, ScopeType } from '../types/rbac.types'
import type { EmployeeListItem } from '@/modules/employees/types/employee.types'

interface TargetOption {
  id: string
  name: string
}

interface RoleAssignmentDialogProps {
  defaultEmployeeId?: string
  trigger?: React.ReactNode
  roles: RoleEntity[]
  employees: EmployeeListItem[]
  branches?: TargetOption[]
  warehouses?: TargetOption[]
  onSubmitAssignment: (data: CreateRoleAssignmentInput) => Promise<boolean>
}

export function RoleAssignmentDialog({
  roles,
  employees,
  branches = [
    { id: '1', name: 'Main HQ Branch' },
    { id: '2', name: 'Downtown Retail Store' },
  ],
  warehouses = [
    { id: '1', name: 'Central Distribution Center' },
    { id: '2', name: 'Retail Store Stockroom' },
  ],
  defaultEmployeeId,
  trigger,
  onSubmitAssignment,
}: RoleAssignmentDialogProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [scopeType, setScopeType] = useState<ScopeType>('COMPANY')
  const [selectedTargets, setSelectedTargets] = useState<string[]>([])
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateRoleAssignmentInput>({
    resolver: zodResolver(createRoleAssignmentSchema),
    defaultValues: {
      employeeId: defaultEmployeeId || '',
      scopeType: 'COMPANY',
      assignmentReason: '',
    },
  })

  const handleScopeChange = (type: ScopeType) => {
    setScopeType(type)
    setSelectedTargets([])
  }

  const toggleTarget = (id: string) => {
    setSelectedTargets((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    )
  }

  const onSubmit = async (data: CreateRoleAssignmentInput) => {
    setServerError(null)

    const payload: CreateRoleAssignmentInput = {
      ...data,
      scopeType,
      targetBranchIds: scopeType === 'BRANCH' ? selectedTargets : undefined,
      targetWarehouseIds: scopeType === 'WAREHOUSE' ? selectedTargets : undefined,
    }

    const success = await onSubmitAssignment(payload)
    if (success) {
      reset()
      setOpen(false)
    } else {
      setServerError(t('security.assignments.failedToCreate'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5">
            <Plus className="h-4 w-4" />
            {t('security.assignments.assignScopedRole')}
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-lg border-border bg-card text-foreground shadow-2xl">
        <DialogHeader className="border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-foreground">
                {t('security.assignments.dialogTitle')}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t('security.assignments.dialogDesc')}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {serverError && (
          <div className="flex items-start gap-2 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-2.5 text-xs text-[var(--status-rose-text)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <div>{serverError}</div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-2">
          {/* Employee Picker */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground/85">{t('security.assignments.targetEmployee')} *</label>
            <select
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              {...register('employeeId')}
            >
              <option value="">{t('security.assignments.selectStaffPlaceholder')}</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.email}) &bull; {emp.employeeNumber}
                </option>
              ))}
            </select>
            {errors.employeeId && (
              <p className="text-[11px] text-red-400">{errors.employeeId.message}</p>
            )}
          </div>

          {/* Role Picker */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground/85">{t('security.assignments.operationalRole')} *</label>
            <select
              className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              {...register('roleId')}
            >
              <option value="">{t('security.assignments.selectRolePlaceholder')}</option>
              <optgroup label={t('security.matrix.businessRoles')}>
                {roles
                  .filter((r) => r.roleType === 'BUSINESS')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label={t('security.matrix.systemRoles')}>
                {roles
                  .filter((r) => r.roleType === 'SYSTEM')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </optgroup>
            </select>
            {errors.roleId && (
              <p className="text-[11px] text-red-400">{errors.roleId.message}</p>
            )}
          </div>

          {/* Scope Type Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground/85">{t('security.assignments.colScope')} *</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleScopeChange('COMPANY')}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                  scopeType === 'COMPANY'
                    ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                    : 'border-border bg-card/40 text-muted-foreground hover:border-border-strong'
                }`}
              >
                <Globe className="h-4 w-4" />
                <span>{t('security.assignments.companyWide')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleScopeChange('BRANCH')}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                  scopeType === 'BRANCH'
                    ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                    : 'border-border bg-card/40 text-muted-foreground hover:border-border-strong'
                }`}
              >
                <Building2 className="h-4 w-4" />
                <span>{t('security.assignments.branchLevel')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleScopeChange('WAREHOUSE')}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-xs font-medium transition-all ${
                  scopeType === 'WAREHOUSE'
                    ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                    : 'border-border bg-card/40 text-muted-foreground hover:border-border-strong'
                }`}
              >
                <WarehouseIcon className="h-4 w-4" />
                <span>{t('security.assignments.warehouseFloor')}</span>
              </button>
            </div>
          </div>

          {/* Target Entity Picker (Branch or Warehouse) */}
          {scopeType === 'BRANCH' && (
            <div className="space-y-1.5 rounded-lg border border-border bg-card/40 p-3">
              <label className="text-xs font-medium text-foreground/85">
                {t('security.assignments.selectBranches')} *
              </label>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {branches.map((b) => (
                  <label
                    key={b.id}
                    className="flex items-center gap-2 text-xs text-foreground/85 cursor-pointer hover:text-white"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTargets.includes(b.id)}
                      onChange={() => toggleTarget(b.id)}
                      className="rounded border-border bg-card text-amber-500"
                    />
                    <span>{b.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {scopeType === 'WAREHOUSE' && (
            <div className="space-y-1.5 rounded-lg border border-border bg-card/40 p-3">
              <label className="text-xs font-medium text-foreground/85">
                {t('security.assignments.selectWarehouses')} *
              </label>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {warehouses.map((w) => (
                  <label
                    key={w.id}
                    className="flex items-center gap-2 text-xs text-foreground/85 cursor-pointer hover:text-white"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTargets.includes(w.id)}
                      onChange={() => toggleTarget(w.id)}
                      className="rounded border-border bg-card text-amber-500"
                    />
                    <span>{w.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Business Justification */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground/85">
              {t('security.assignments.justificationLabel')}
            </label>
            <Input
              placeholder={t('security.assignments.justificationPlaceholder')}
              className="border-border bg-card text-foreground text-xs"
              {...register('assignmentReason')}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-white text-xs"
            >
              {t('common.actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold text-xs"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  {t('security.assignments.assigningRole')}
                </>
              ) : (
                t('security.assignments.confirmAssignment')
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}


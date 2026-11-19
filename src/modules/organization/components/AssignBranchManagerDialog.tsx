/**
 * Dedicated Assign / Reassign Branch Manager Dialog
 * @module modules/organization/components/AssignBranchManagerDialog
 */

import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { UserCheck, GitBranch, AlertTriangle, Loader2, ShieldAlert } from 'lucide-react'
import { BranchManagerCombobox } from './BranchManagerCombobox'
import { useAssignBranchManager } from '../hooks/useBranchManagers'

interface AssignBranchManagerDialogProps {
  isOpen: boolean
  onClose: () => void
  branch: {
    id: string
    branchCode: string
    name: string
    companyId: string
    managerEmployeeId?: string | null
    manager?: {
      fullName: string
      employeeNumber: string
      status: string
      isAuthActive?: boolean
    } | null
  } | null
  onSuccess?: () => void
}

export const AssignBranchManagerDialog: React.FC<AssignBranchManagerDialogProps> = ({
  isOpen,
  onClose,
  branch,
  onSuccess,
}) => {
  const { t } = useTranslation()
  const assignMutation = useAssignBranchManager()

  const [selectedManagerId, setSelectedManagerId] = useState<string>('')
  const [reason, setReason] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (branch && isOpen) {
      setSelectedManagerId(branch.managerEmployeeId || '')
      setReason('')
      setErrorMessage(null)
    }
  }, [branch, isOpen])

  if (!branch) return null

  const isReassignment = Boolean(branch.managerEmployeeId)
  const isUnchanged = branch.managerEmployeeId === selectedManagerId

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedManagerId) {
      setErrorMessage(
        t('lookups.pages.branches.managerRequired', 'Please select an eligible employee to manage this branch.')
      )
      return
    }

    setErrorMessage(null)
    try {
      await assignMutation.mutateAsync({
        branchId: branch.id,
        managerEmployeeId: selectedManagerId,
        reason: reason.trim() || undefined,
      })
      onSuccess?.()
      onClose()
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to assign branch manager.')
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">
                {isReassignment
                  ? t('lookups.pages.branches.reassignManagerTitle', 'Reassign Branch Manager')
                  : t('lookups.pages.branches.assignManagerTitle', 'Assign Branch Manager')}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {t(
                  'lookups.pages.branches.assignManagerSubtitle',
                  'Every branch requires an active, authenticated manager from the employee roster.'
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {errorMessage && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Branch Target Summary */}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-amber-500" />
                {t('lookups.pages.branches.colBranch', 'Branch')}:
              </span>
              <span className="font-semibold text-foreground">
                <span className="font-mono text-amber-600 dark:text-amber-400 mr-1.5">
                  {branch.branchCode}
                </span>
                {branch.name}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
              <span className="text-muted-foreground">
                {t('lookups.pages.branches.currentManager', 'Current Manager')}:
              </span>
              <span className="font-medium text-foreground">
                {branch.manager ? (
                  <span className="inline-flex items-center gap-1.5">
                    {branch.manager.fullName} ({branch.manager.employeeNumber})
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold italic">
                    {t('lookups.pages.branches.unassigned', 'Unassigned')}
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Manager Picker */}
          <div className="space-y-1.5">
            <Label htmlFor="branch-manager-combobox" className="text-xs font-semibold">
              {t('lookups.pages.branches.designatedManager', 'Designated Branch Manager')}{' '}
              <span className="text-destructive">*</span>
            </Label>
            <BranchManagerCombobox
              id="branch-manager-combobox"
              companyId={branch.companyId}
              currentBranchId={branch.id}
              value={selectedManagerId}
              onChange={setSelectedManagerId}
              placeholder={t('lookups.pages.branches.selectManagerPrompt', 'Choose active employee...')}
            />
            <p className="text-[11px] text-muted-foreground">
              {t(
                'lookups.pages.branches.managerPickerHelper',
                'Only ACTIVE employees with linked authentication accounts are eligible.'
              )}
            </p>
          </div>

          {/* Administrative Reason / Notes */}
          <div className="space-y-1.5">
            <Label htmlFor="assign-reason" className="text-xs font-semibold">
              {t('lookups.pages.branches.assignReasonLabel', 'Administrative Justification / Reason')}
            </Label>
            <Textarea
              id="assign-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t(
                'lookups.pages.branches.assignReasonPlaceholder',
                'e.g., Promotion, internal rotation, or opening new branch...'
              )}
              className="text-xs min-h-[64px]"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={assignMutation.isPending}
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={assignMutation.isPending || !selectedManagerId || isUnchanged}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium gap-1.5"
            >
              {assignMutation.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {t('common.saving', 'Saving...')}
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  {isReassignment
                    ? t('lookups.pages.branches.saveReassignment', 'Update Manager')
                    : t('lookups.pages.branches.saveAssignment', 'Assign Manager')}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

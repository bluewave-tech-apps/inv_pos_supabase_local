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
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { GitBranch, Building2, AlertTriangle, Loader2, UserCheck, ShieldAlert } from 'lucide-react'
import { updateBranchServerFn } from '../api/organization.server'
import { BranchManagerCombobox } from './BranchManagerCombobox'

interface BranchEditDialogProps {
  isOpen: boolean
  onClose: () => void
  branch: any | null
  companies: any[]
  branchTypes: any[]
  allBranches: any[]
  canAssignManager?: boolean
  onSuccess: () => void
}

export const BranchEditDialog: React.FC<BranchEditDialogProps> = ({
  isOpen,
  onClose,
  branch,
  companies,
  branchTypes,
  allBranches,
  canAssignManager = false,
  onSuccess,
}) => {
  const { t } = useTranslation()

  const [formData, setFormData] = useState({
    id: '',
    companyId: '',
    branchCode: '',
    name: '',
    branchTypeId: 1,
    parentBranchId: '',
    managerEmployeeId: '',
    email: '',
    phone: '',
    isActive: true,
  })

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (branch && isOpen) {
      setFormData({
        id: branch.id?.toString() || '',
        companyId: branch.companyId?.toString() || '',
        branchCode: branch.branchCode || '',
        name: branch.name || '',
        branchTypeId: branch.branchTypeId ? Number(branch.branchTypeId) : 1,
        parentBranchId: branch.parentBranchId?.toString() || '',
        managerEmployeeId: branch.managerEmployeeId?.toString() || '',
        email: branch.email || '',
        phone: branch.phone || '',
        isActive: branch.isActive ?? true,
      })
      setFormError(null)
    }
  }, [branch, isOpen])

  // Calculate invalid parent options (self + any descendants) to prevent circular hierarchies
  const invalidParentIds = React.useMemo(() => {
    if (!branch?.id) return new Set<string>()
    const currentId = branch.id.toString()
    const invalid = new Set<string>([currentId])

    // Find all children recursively
    let added = true
    while (added) {
      added = false
      for (const b of allBranches) {
        const bId = b.id?.toString()
        const parentId = b.parentBranchId?.toString()
        if (parentId && invalid.has(parentId) && !invalid.has(bId)) {
          invalid.add(bId)
          added = true
        }
      }
    }
    return invalid
  }, [branch?.id, allBranches])

  const eligibleParentBranches = allBranches.filter(
    (b) => !invalidParentIds.has(b.id?.toString())
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!branch?.id) return

    setIsSubmitting(true)
    setFormError(null)

    try {
      if (!formData.name.trim()) {
        throw new Error('Branch name is required')
      }
      if (!formData.branchCode.trim()) {
        throw new Error('Branch code is required')
      }

      await updateBranchServerFn({
        data: {
          id: formData.id,
          companyId: formData.companyId,
          branchCode: formData.branchCode.trim().toUpperCase(),
          name: formData.name.trim(),
          branchTypeId: Number(formData.branchTypeId),
          parentBranchId: formData.parentBranchId ? formData.parentBranchId : null,
          ...(canAssignManager
            ? { managerEmployeeId: formData.managerEmployeeId ? formData.managerEmployeeId : null }
            : {}),
          email: formData.email ? formData.email.trim() : null,
          phone: formData.phone ? formData.phone.trim() : null,
          isActive: formData.isActive,
        },
      })

      onSuccess()
      onClose()
    } catch (err: any) {
      console.error('Failed to update branch:', err)
      setFormError(err?.message || 'Failed to update branch')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-amber-500" />
            <DialogTitle>
              {t('lookups.pages.branches.editTitle', 'Edit Branch')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'lookups.pages.branches.editDescription',
              'Update branch parameters, parent hierarchy, and operational status.'
            )}
          </DialogDescription>
        </DialogHeader>

        {formError && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          {/* Company (Read-only for existing branch) */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('lookups.pages.branches.colCompany', 'Company')}
            </Label>
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-medium">
                {companies.find((c) => c.id?.toString() === formData.companyId)?.legalName || 'Enterprise'}
              </span>
            </div>
          </div>

          {/* Branch Code & Name */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="branchCode" className="text-xs font-medium">
                {t('lookups.pages.branches.colCode', 'Branch Code')} *
              </Label>
              <Input
                id="branchCode"
                value={formData.branchCode}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, branchCode: e.target.value.toUpperCase() }))
                }
                placeholder="BR-001"
                className="font-mono text-xs uppercase"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branchTypeId" className="text-xs font-medium">
                {t('lookups.pages.branches.colType', 'Branch Type')} *
              </Label>
              <select
                id="branchTypeId"
                value={formData.branchTypeId}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, branchTypeId: Number(e.target.value) }))
                }
                className="w-full h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                {branchTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branchName" className="text-xs font-medium">
              {t('lookups.pages.branches.colName', 'Branch Name')} *
            </Label>
            <Input
              id="branchName"
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Cairo Main Branch"
              className="text-xs"
              required
            />
          </div>

          {/* Parent Branch Selection with Circular Protection */}
          <div className="space-y-1.5">
            <Label htmlFor="parentBranchId" className="text-xs font-medium">
              {t('lookups.pages.branches.colParent', 'Parent Branch')}
            </Label>
            <select
              id="parentBranchId"
              value={formData.parentBranchId}
              onChange={(e) => setFormData((prev) => ({ ...prev, parentBranchId: e.target.value }))}
              className="w-full h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="">{t('lookups.pages.branches.parentNone', 'None (Root Branch)')}</option>
              {eligibleParentBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.branchCode} - {b.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              * Descendants and self are hidden to prevent circular parent references.
            </p>
          </div>

          {/* Branch Manager */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">
              {t('lookups.pages.branches.colManager', 'Branch Manager')} *
            </Label>
            {canAssignManager ? (
              <BranchManagerCombobox
                companyId={formData.companyId}
                currentBranchId={formData.id}
                value={formData.managerEmployeeId}
                onChange={(empId) => setFormData((prev) => ({ ...prev, managerEmployeeId: empId }))}
                placeholder={t('lookups.pages.branches.selectManagerPrompt', 'Choose active employee...')}
              />
            ) : (
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                <span className="text-slate-700 dark:text-slate-300 font-medium">
                  {branch?.manager?.fullName || t('lookups.pages.branches.unassigned', 'Unassigned')}
                </span>
                <span className="text-[10px] text-muted-foreground italic flex items-center gap-1">
                  <ShieldAlert className="h-3 w-3" />
                  {t('lookups.pages.branches.managerAssignRestricted', 'Read-only')}
                </span>
              </div>
            )}
            <p className="text-[11px] text-slate-400">
              * Every active branch must have a designated manager who is active and authenticated.
            </p>
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="phone" className="text-xs font-medium">
                Phone
              </Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+20 100 123 4567"
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="branch@company.com"
                className="text-xs"
              />
            </div>
          </div>

          {/* Active Status */}
          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="isActive"
              checked={formData.isActive}
              onChange={(e) => setFormData((prev) => ({ ...prev, isActive: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <Label htmlFor="isActive" className="text-xs font-medium cursor-pointer">
              Active Operational Status
            </Label>
          </div>

          <DialogFooter className="pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold gap-1.5"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('common.saveChanges', 'Save Changes')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}


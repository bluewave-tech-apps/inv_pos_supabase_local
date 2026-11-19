import React, { useEffect, useState } from 'react'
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
import { Badge } from '@/components/ui/badge'
import {
  GitBranch,
  Building2,
  Phone,
  Mail,
  Calendar,
  Layers,
  Warehouse,
  Store,
  FolderTree,
  Edit2,
  CheckCircle2,
  XCircle,
  Loader2,
  UserCheck,
  UserX,
  ShieldCheck,
  UserCog,
} from 'lucide-react'
import { getBranchByIdServerFn } from '../api/organization.server'

interface BranchDetailsDialogProps {
  isOpen: boolean
  onClose: () => void
  branchId: string | null
  onOpenEdit?: (branch: any) => void
  onOpenAssignManager?: (branch: any) => void
  canEdit?: boolean
  canAssignManager?: boolean
}

export const BranchDetailsDialog: React.FC<BranchDetailsDialogProps> = ({
  isOpen,
  onClose,
  branchId,
  onOpenEdit,
  onOpenAssignManager,
  canEdit = false,
  canAssignManager = false,
}) => {
  const { t } = useTranslation()
  const [branch, setBranch] = useState<any | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !branchId) {
      setBranch(null)
      setError(null)
      return
    }

    setIsLoading(true)
    setError(null)

    getBranchByIdServerFn({ data: branchId })
      .then((data) => {
        setBranch(data)
      })
      .catch((err: any) => {
        console.error('Failed to fetch branch details:', err)
        setError(err?.message || 'Failed to load branch details')
      })
      .finally(() => {
        setIsLoading(false)
      })
  }, [isOpen, branchId])

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-amber-500" />
            <DialogTitle className="text-lg font-bold">
              {branch?.name || t('lookups.pages.branches.detailsTitle', 'Branch Details')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'lookups.pages.branches.detailsSubtitle',
              'Operational specifications, contact channels, and organizational relationships.'
            )}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-amber-500 mb-2" />
            <p className="text-sm font-medium">Loading branch details...</p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        ) : branch ? (
          <div className="space-y-6 py-2">
            {/* Header Highlights */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                    {branch.branchCode}
                  </span>
                  <Badge variant="outline" className="text-xs">
                    {branch.branchTypeName}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>{branch.companyName}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold ${
                    branch.isActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {branch.isActive ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  {branch.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            </div>

            {/* Branch Manager Section */}
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-amber-500" />
                  {t('lookups.pages.branches.colManager', 'Branch Manager')}
                </span>

                {canAssignManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 gap-1.5"
                    onClick={() => {
                      onClose()
                      onOpenAssignManager?.(branch)
                    }}
                  >
                    <UserCog className="h-3.5 w-3.5" />
                    {branch.manager
                      ? t('lookups.pages.branches.reassignAction', 'Change Manager')
                      : t('lookups.pages.branches.assignAction', 'Assign Manager')}
                  </Button>
                )}
              </div>

              {branch.manager ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span>{branch.manager.fullName}</span>
                        <span className="font-mono text-xs text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          {branch.manager.employeeNumber}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {branch.manager.jobTitle || 'Branch Executive'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Badge
                        className={`text-[11px] ${
                          branch.manager.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {branch.manager.status}
                      </Badge>
                      <Badge
                        className={`text-[11px] ${
                          branch.manager.isAuthActive
                            ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {branch.manager.isAuthActive ? 'Auth Active' : 'Auth Banned/Inactive'}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    {branch.manager.email && (
                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Mail className="h-3 w-3 text-slate-400" />
                        {branch.manager.email}
                      </span>
                    )}
                    {branch.manager.phone && (
                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Phone className="h-3 w-3 text-slate-400" />
                        {branch.manager.phone}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between p-2.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400">
                  <span className="flex items-center gap-1.5 font-medium">
                    <UserX className="h-4 w-4" />
                    {t('lookups.pages.branches.unassignedNotice', 'No manager assigned. Every branch must have a designated manager.')}
                  </span>
                </div>
              )}
            </div>

            {/* General Specs & Hierarchy */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-slate-400 font-medium">Parent Branch</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-amber-500" />
                  {branch.parentBranchName || 'None (Root Level Branch)'}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-slate-400 font-medium">Contact Channels</span>
                <div className="space-y-0.5">
                  {branch.phone && (
                    <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {branch.phone}
                    </p>
                  )}
                  {branch.email && (
                    <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {branch.email}
                    </p>
                  )}
                  {!branch.phone && !branch.email && (
                    <p className="text-slate-400 italic">No contact information provided</p>
                  )}
                </div>
              </div>
            </div>

            {/* Operational Metrics Chips */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Associated Operations
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] text-center">
                  <GitBranch className="h-4 w-4 mx-auto text-amber-500 mb-1" />
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {branch.counts?.childBranches ?? 0}
                  </div>
                  <span className="text-[10px] text-slate-500">Sub-branches</span>
                </div>

                <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] text-center">
                  <FolderTree className="h-4 w-4 mx-auto text-blue-500 mb-1" />
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {branch.counts?.departments ?? 0}
                  </div>
                  <span className="text-[10px] text-slate-500">Departments</span>
                </div>

                <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] text-center">
                  <Store className="h-4 w-4 mx-auto text-emerald-500 mb-1" />
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {branch.counts?.stores ?? 0}
                  </div>
                  <span className="text-[10px] text-slate-500">Stores / Outlets</span>
                </div>

                <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] text-center">
                  <Warehouse className="h-4 w-4 mx-auto text-purple-500 mb-1" />
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {branch.counts?.warehouses ?? 0}
                  </div>
                  <span className="text-[10px] text-slate-500">Warehouses</span>
                </div>
              </div>
            </div>

            {/* Associated Child Branches & Departments Details */}
            {branch.childBranches && branch.childBranches.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Direct Sub-Branches ({branch.childBranches.length})
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                  {branch.childBranches.map((child: any) => (
                    <span
                      key={child.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium"
                    >
                      <GitBranch className="h-3 w-3 text-amber-500" />
                      <span className="font-mono text-amber-600 dark:text-amber-400">{child.branchCode}</span>
                      <span>{child.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Timestamps */}
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                Created: {new Date(branch.createdAt).toLocaleDateString()}
              </span>
              <span>Updated: {new Date(branch.updatedAt).toLocaleDateString()}</span>
            </div>
          </div>
        ) : null}

        <DialogFooter className="flex items-center justify-between sm:justify-between w-full pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t('common.close', 'Close')}
          </Button>

          {canEdit && branch && (
            <Button
              variant="default"
              size="sm"
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold gap-1.5"
              onClick={() => {
                onClose()
                if (onOpenEdit) onOpenEdit(branch)
              }}
            >
              <Edit2 className="h-3.5 w-3.5" />
              {t('lookups.pages.branches.editAction', 'Edit Branch')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


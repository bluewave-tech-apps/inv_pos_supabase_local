/**
 * Assignment Approval Inbox UI Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle,
  XCircle,
  Clock,
  Warehouse,
  Store,
  ShieldAlert,
  AlertCircle,
  Check,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  StoreWarehouseAssignmentDTO,
  ReviewAssignmentInput,
} from '../types/store-warehouse.types'

export interface AssignmentApprovalListProps {
  pendingAssignments: StoreWarehouseAssignmentDTO[]
  onReview: (input: ReviewAssignmentInput) => Promise<void>
  isLoading?: boolean
}

export const AssignmentApprovalList: React.FC<AssignmentApprovalListProps> = ({
  pendingAssignments,
  onReview,
  isLoading = false,
}) => {
  const { t, i18n } = useTranslation('stores')
  const isAr = i18n.language?.startsWith('ar')
  const [selectedForReject, setSelectedForReject] = useState<StoreWarehouseAssignmentDTO | null>(
    null
  )
  const [rejectionReason, setRejectionReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const handleApprove = async (assignment: StoreWarehouseAssignmentDTO) => {
    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await onReview({
        assignmentId: assignment.id,
        action: 'APPROVE',
      })
      setSuccessMessage(
        t('approvalsUi.approvedSuccess', {
          store: assignment.storeName || t('approvalsUi.storeFallback'),
          warehouse: assignment.warehouseName,
        })
      )
    } catch (err: any) {
      setErrorMessage(err.message || t('approvalsUi.approveFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedForReject) return
    if (!rejectionReason.trim()) {
      setErrorMessage(t('approvalsUi.rejectReasonRequired'))
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await onReview({
        assignmentId: selectedForReject.id,
        action: 'REJECT',
        rejectionReason: rejectionReason.trim(),
      })
      setSuccessMessage(
        t('approvalsUi.rejectedSuccess', {
          store: selectedForReject.storeName || t('approvalsUi.storeFallback'),
          warehouse: selectedForReject.warehouseName,
        })
      )
      setSelectedForReject(null)
      setRejectionReason('')
    } catch (err: any) {
      setErrorMessage(err.message || t('approvalsUi.rejectFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="p-8 text-center text-sm text-zinc-500">
        {t('approvalsUi.loading')}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-center gap-2 text-xs text-red-700 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {pendingAssignments.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-zinc-50/50 dark:bg-zinc-900/50">
          <Clock className="h-8 w-8 mx-auto text-zinc-400 mb-2" />
          <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {t('approvalsUi.emptyTitle')}
          </h4>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            {t('approvalsUi.emptySubtitle')}
          </p>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">{t('approvalsUi.colStore')}</th>
                  <th className="py-3 px-4">{t('approvalsUi.colTargetWh')}</th>
                  <th className="py-3 px-4">{t('approvalsUi.colPriority')}</th>
                  <th className="py-3 px-4">{t('approvalsUi.colCapabilities')}</th>
                  <th className="py-3 px-4">{t('approvalsUi.colSubmitted')}</th>
                  <th className="py-3 px-4 text-end">{t('approvalsUi.colReviewAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {pendingAssignments.map((assignment) => (
                  <tr
                    key={assignment.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <Store className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0" />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {assignment.storeName || t('approvalsUi.storeOutletFallback')}
                          </p>
                          <p className="text-[11px] text-zinc-500 font-mono">
                            {assignment.storeCode || assignment.storeId} • {assignment.branchName}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <Warehouse className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {assignment.warehouseName}
                            </span>
                            {assignment.isCentral && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 rounded">
                                {t('approvalsUi.centralBadge')}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 font-mono">
                            {assignment.warehouseCode}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center justify-center font-bold px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                        {t('approvalsUi.rankBadge', { priority: assignment.priority })}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {assignment.canSell && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-medium rounded">
                            {t('approvalsUi.capSales')}
                          </span>
                        )}
                        {assignment.canFulfill && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-medium rounded">
                            {t('approvalsUi.capFulfillment')}
                          </span>
                        )}
                        {assignment.canReplenish && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-medium rounded">
                            {t('approvalsUi.capReplenishment')}
                          </span>
                        )}
                        {assignment.canReceiveReturns && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 font-medium rounded">
                            {t('approvalsUi.capReturns')}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-zinc-500 text-[11px]">
                      {new Date(assignment.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                    </td>

                    <td className="py-3.5 px-4 text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSubmitting}
                          onClick={() => handleApprove(assignment)}
                          className="h-7 text-xs border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                        >
                          <Check className="h-3.5 w-3.5 me-1" />
                          {t('approvalsUi.approveBtn')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSubmitting}
                          onClick={() => {
                            setSelectedForReject(assignment)
                            setRejectionReason('')
                            setErrorMessage(null)
                          }}
                          className="h-7 text-xs border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                        >
                          <X className="h-3.5 w-3.5 me-1" />
                          {t('approvalsUi.rejectBtn')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      {selectedForReject && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-red-600">
              <ShieldAlert className="h-5 w-5" />
              <h3 className="font-semibold text-sm">{t('approvalsUi.denyModalTitle')}</h3>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('approvalsUi.denyModalBodyPrefix')}{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {selectedForReject.storeName || t('approvalsUi.storeOutletFallback')}
              </strong>{' '}
              {t('approvalsUi.denyModalBodyMiddle')}{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {selectedForReject.warehouseName}
              </strong>
              . {t('approvalsUi.denyModalBodySuffix')}
            </p>

            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('approvalsUi.rejectionReasonLabel')} *
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder={t('approvalsUi.rejectionPlaceholder')}
                  className="w-full text-xs p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setSelectedForReject(null)}
                >
                  {t('approvalsUi.cancel')}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isSubmitting ? t('approvalsUi.denying') : t('approvalsUi.confirmRejection')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

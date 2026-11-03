/**
 * Central Warehouse Service Branches Management UI Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from 'react'
import {
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
  X,
  Check,
  PowerOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  WarehouseServiceBranchDTO,
  RequestWarehouseServiceInput,
  ReviewWarehouseServiceInput,
} from '../types/service-branches.types'

export interface WarehouseServiceBranchesProps {
  warehouseId: string
  warehouseName: string
  warehouseCode: string
  isCentral: boolean
  services: WarehouseServiceBranchDTO[]
  availableBranches: Array<{ id: string; branchCode: string; name: string }>
  onRequestService: (input: RequestWarehouseServiceInput) => Promise<void>
  onReviewService: (input: ReviewWarehouseServiceInput) => Promise<void>
  onDeactivateService: (serviceId: string) => Promise<void>
  isLoading?: boolean
}

export const WarehouseServiceBranches: React.FC<WarehouseServiceBranchesProps> = ({
  warehouseId,
  warehouseName,
  warehouseCode,
  isCentral,
  services,
  availableBranches,
  onRequestService,
  onReviewService,
  onDeactivateService,
  isLoading = false,
}) => {
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false)
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [selectedForReject, setSelectedForReject] = useState<WarehouseServiceBranchDTO | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedBranchId) return

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await onRequestService({
        warehouseId,
        branchId: selectedBranchId,
      })
      setSuccessMessage('Branch service authorization request submitted.')
      setIsRequestModalOpen(false)
      setSelectedBranchId('')
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to request service authorization')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleApprove = async (service: WarehouseServiceBranchDTO) => {
    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await onReviewService({
        serviceId: service.id,
        action: 'APPROVE',
      })
      setSuccessMessage(`Approved service authorization for branch "${service.branchName}"`)
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to approve service authorization')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedForReject) return
    if (!rejectionReason.trim()) {
      setErrorMessage('Formal rejection reason is required')
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await onReviewService({
        serviceId: selectedForReject.id,
        action: 'REJECT',
        rejectionReason: rejectionReason.trim(),
      })
      setSuccessMessage(`Rejected service authorization for branch "${selectedForReject.branchName}"`)
      setSelectedForReject(null)
      setRejectionReason('')
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to reject service authorization')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeactivate = async (service: WarehouseServiceBranchDTO) => {
    if (
      !window.confirm(
        `Are you sure you want to revoke service authorization for branch "${service.branchName}"?`
      )
    ) {
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    setSuccessMessage(null)
    try {
      await onDeactivateService(service.id)
      setSuccessMessage(`Service authorization for branch "${service.branchName}" revoked.`)
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to revoke service authorization')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isCentral) {
    return (
      <div className="p-8 text-center border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900">
        <Building2 className="h-8 w-8 text-zinc-400 mx-auto mb-2" />
        <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          Local Facility
        </h4>
        <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
          Warehouse {warehouseName} ({warehouseCode}) is classified as a Local branch facility. Central multi-branch service authorization applies only to company-level Central Warehouses.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Authorized Service Branches
          </h3>
          <p className="text-xs text-zinc-500">
            Operating branches authorized to route store orders and replenishment from this Central Warehouse.
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => setIsRequestModalOpen(true)}
          className="bg-purple-600 hover:bg-purple-700 text-white text-xs"
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Authorize New Branch
        </Button>
      </div>

      {errorMessage && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-center gap-2 text-xs text-red-700 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {isLoading ? (
        <div className="p-8 text-center text-xs text-zinc-500">Loading service branches...</div>
      ) : services.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-zinc-50/50 dark:bg-zinc-900/50">
          <Building2 className="h-8 w-8 text-zinc-400 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            No Service Authorizations
          </h4>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            This central warehouse has not authorized any branches yet. Click &quot;Authorize New Branch&quot; to establish service relationships.
          </p>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Operating Branch</th>
                  <th className="py-3 px-4">Authorization Status</th>
                  <th className="py-3 px-4">Approved By</th>
                  <th className="py-3 px-4">Authorized On</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {services.map((svc) => (
                  <tr
                    key={svc.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-zinc-500" />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {svc.branchName}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-500">{svc.branchCode}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          svc.approvalStatus === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : svc.approvalStatus === 'PENDING'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                        }`}
                      >
                        {svc.approvalStatus === 'APPROVED' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : svc.approvalStatus === 'PENDING' ? (
                          <Clock className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {svc.approvalStatus}
                      </span>
                      {svc.rejectionReason && (
                        <p className="text-[10px] text-red-600 mt-1 max-w-xs">
                          {svc.rejectionReason}
                        </p>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-zinc-700 dark:text-zinc-300">
                      {svc.approvedByName || '—'}
                    </td>

                    <td className="py-3.5 px-4 text-zinc-500 text-[11px]">
                      {svc.approvedAt ? new Date(svc.approvedAt).toLocaleDateString() : '—'}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      {svc.approvalStatus === 'PENDING' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isSubmitting}
                            onClick={() => handleApprove(svc)}
                            className="h-7 text-xs border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                          >
                            <Check className="h-3.5 w-3.5 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isSubmitting}
                            onClick={() => {
                              setSelectedForReject(svc)
                              setRejectionReason('')
                            }}
                            className="h-7 text-xs border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                          >
                            <X className="h-3.5 w-3.5 mr-1" />
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isSubmitting}
                          onClick={() => handleDeactivate(svc)}
                          className="h-7 text-xs text-zinc-500 hover:text-red-600"
                        >
                          <PowerOff className="h-3.5 w-3.5 mr-1" />
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Authorize Branch Modal */}
      {isRequestModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Authorize Central Warehouse Access
              </h3>
              <button
                onClick={() => setIsRequestModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Grant branch permission to route store orders, stock reservations, and replenishment through Central Warehouse{' '}
              <strong>{warehouseName}</strong>.
            </p>

            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Select Operating Branch *
                </label>
                <select
                  required
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                >
                  <option value="">Choose a branch...</option>
                  {availableBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.branchCode} - {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsRequestModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting || !selectedBranchId}
                  className="bg-purple-600 hover:bg-purple-700 text-white"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Authorization'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {selectedForReject && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-red-600">
              <ShieldAlert className="h-5 w-5" />
              <h3 className="font-semibold text-sm">Deny Branch Service Request</h3>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Provide formal justification for denying branch{' '}
              <strong>{selectedForReject.branchName}</strong> access to Central Warehouse{' '}
              <strong>{warehouseName}</strong>.
            </p>

            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Rejection Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Branch lacks certified cold-chain transit to this hub."
                  className="w-full text-xs p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedForReject(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isSubmitting ? 'Denying...' : 'Confirm Denial'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}


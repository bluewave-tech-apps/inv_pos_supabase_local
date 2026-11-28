/**
 * Version Approval Review Drawer Component
 * Feature: 012-price-list-engine (US9: T081)
 *
 * Provides managerial review of price list versions submitted for approval,
 * enforcing Separation of Duties and recording audit justification.
 */

import React, { useState } from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  User,
  FileText,
} from 'lucide-react'
import {
  approveVersionServerFn,
  rejectVersionServerFn,
} from '../api/price-versions.api'
import type { PriceListVersionDTO } from '../types/pricing.types'

interface VersionApprovalReviewDrawerProps {
  version: PriceListVersionDTO | null
  currentEmployeeId?: string
  canBypassSod?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onActionComplete?: () => void
}

export const VersionApprovalReviewDrawer: React.FC<VersionApprovalReviewDrawerProps> = ({
  version,
  currentEmployeeId,
  canBypassSod = false,
  open,
  onOpenChange,
  onActionComplete,
}) => {
  const [approvalNotes, setApprovalNotes] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!version) return null

  // Check Separation of Duties
  const isSubmitter =
    Boolean(currentEmployeeId) &&
    Boolean(version.submittedByEmployeeId) &&
    version.submittedByEmployeeId === currentEmployeeId
  const isBlockedBySod = isSubmitter && !canBypassSod

  const handleApprove = async () => {
    if (isBlockedBySod) {
      setError('Separation of Duties violation: Submitter cannot self-approve a price list version.')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await approveVersionServerFn({
        data: {
          versionId: version.id,
          approvalNotes: approvalNotes || 'Approved version for publishing',
          actorEmployeeId: currentEmployeeId,
        },
      })
      onOpenChange(false)
      if (onActionComplete) onActionComplete()
    } catch (err: any) {
      setError(err?.message || 'Failed to approve version.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!rejectionReason || rejectionReason.trim().length < 5) {
      setError('A rejection reason of at least 5 characters is required.')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await rejectVersionServerFn({
        data: {
          versionId: version.id,
          rejectionReason: rejectionReason.trim(),
          actorEmployeeId: currentEmployeeId,
        },
      })
      onOpenChange(false)
      if (onActionComplete) onActionComplete()
    } catch (err: any) {
      setError(err?.message || 'Failed to reject version.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md flex flex-col">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <SheetTitle>Managerial Version Review</SheetTitle>
          </div>
          <SheetDescription>
            Review submission metadata and approve or reject Price List Version v{version.versionNumber}.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 py-3 text-xs overflow-y-auto">
          {error && (
            <div className="p-2.5 bg-destructive/10 text-destructive rounded-md text-xs">
              {error}
            </div>
          )}

          {/* Separation of Duties Warning / Bypass Notice */}
          {isBlockedBySod && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 text-amber-800 dark:text-amber-200 rounded-lg space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Separation of Duties Notice
              </div>
              <p>
                You submitted this version for review. To ensure governance integrity, another
                authorized employee must review and approve it.
              </p>
            </div>
          )}

          {isSubmitter && canBypassSod && (
            <div className="p-3 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 text-blue-800 dark:text-blue-200 rounded-lg space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                Separation of Duties Bypass Authorized
              </div>
              <p>
                You submitted this version. Your role includes SoD bypass permission; self-approval
                will be explicitly logged in the audit trail.
              </p>
            </div>
          )}

          {/* Version Metadata Card */}
          <div className="border rounded-lg p-3 bg-muted/20 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">Version #{version.versionNumber}</span>
              <Badge variant="outline">{version.status}</Badge>
            </div>

            <div className="space-y-1 text-muted-foreground pt-1">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Effective From:{' '}
                <span className="text-foreground">
                  {new Date(version.effectiveFrom).toLocaleDateString()}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" /> Submitted By:{' '}
                <span className="text-foreground">
                  {version.submittedByEmployeeName || `Employee #${version.submittedByEmployeeId || 'N/A'}`}
                </span>
              </div>
              {version.submittedAt && (
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Submitted At:{' '}
                  <span className="text-foreground">
                    {new Date(version.submittedAt).toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            {version.notes && (
              <div className="pt-2 border-t text-[11px]">
                <span className="text-muted-foreground block font-medium">Submission Notes:</span>
                <p className="text-foreground mt-0.5">{version.notes}</p>
              </div>
            )}
          </div>

          {/* Approval Input */}
          <div className="space-y-2 pt-2">
            <Label htmlFor="approval-notes" className="text-xs">
              Approval Justification / Notes
            </Label>
            <Input
              id="approval-notes"
              placeholder="e.g. Reviewed pricing changes against supplier catalogue"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              disabled={isBlockedBySod}
              className="h-8 text-xs"
            />
          </div>

          {/* Rejection Input */}
          <div className="space-y-2 pt-2 border-t">
            <Label htmlFor="rejection-reason" className="text-xs text-destructive">
              Rejection Reason (Required if Rejecting)
            </Label>
            <Input
              id="rejection-reason"
              placeholder="e.g. Margin below acceptable threshold for Item X"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t">
          <Button
            variant="destructive"
            size="sm"
            onClick={handleReject}
            disabled={isSubmitting || !rejectionReason.trim()}
            className="gap-1"
          >
            <XCircle className="h-3.5 w-3.5" /> Reject Version
          </Button>
          <Button
            size="sm"
            onClick={handleApprove}
            disabled={isSubmitting || isBlockedBySod}
            className="gap-1 bg-emerald-600 hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Approve Version
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

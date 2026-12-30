/**
 * Version Manager Drawer / Panel Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/VersionManagerDrawer
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatLocaleDate } from '@/lib/i18n/format'
import {
  Layers,
  Copy,
  Plus,
  Send,
  CheckCircle,
  XCircle,
  Lock,
  Archive,
  Calendar,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { PriceListVersionDTO, VersionStatus } from '../types/pricing.types'

interface VersionManagerDrawerProps {
  priceListId: string
  priceListName: string
  versions: PriceListVersionDTO[]
  selectedVersionId?: string | null
  onSelectVersion: (versionId: string) => void
  onCreateDraft: (data: { effectiveFrom: string; notes?: string }) => Promise<void>
  onCloneVersion: (sourceVersionId: string, notes?: string) => Promise<void>
  onSubmitVersion: (versionId: string, notes: string) => Promise<void>
  onApproveVersion: (versionId: string, notes?: string) => Promise<void>
  onRejectVersion: (versionId: string, reason: string) => Promise<void>
  onPublishVersion: (versionId: string) => Promise<void>
  onRetireVersion: (versionId: string) => Promise<void>
}

export function VersionManagerDrawer({
  priceListId,
  priceListName,
  versions,
  selectedVersionId,
  onSelectVersion,
  onCreateDraft,
  onCloneVersion,
  onSubmitVersion,
  onApproveVersion,
  onRejectVersion,
  onPublishVersion,
  onRetireVersion,
}: VersionManagerDrawerProps) {
  const { t, i18n } = useTranslation('pricing')
  const [isNewDraftOpen, setIsNewDraftOpen] = useState(false)
  const [isCloneOpen, setIsCloneOpen] = useState(false)
  const [cloneSourceId, setCloneSourceId] = useState<string | null>(null)
  const [isSubmitOpen, setIsSubmitOpen] = useState(false)
  const [isApproveOpen, setIsApproveOpen] = useState(false)
  const [isRejectOpen, setIsRejectOpen] = useState(false)
  const [isPublishOpen, setIsPublishOpen] = useState(false)
  const [targetVersionId, setTargetVersionId] = useState<string | null>(null)

  // Dialog fields
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 16))
  const [notes, setNotes] = useState('')
  const [approvalNotes, setApprovalNotes] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const getStatusBadge = (status: VersionStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <Badge variant="secondary" className="bg-slate-100 text-slate-700 border-slate-200">
            {t('versionStatus.DRAFT')}
          </Badge>
        )
      case 'PENDING_APPROVAL':
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300">
            {t('versionStatus.PENDING_APPROVAL')}
          </Badge>
        )
      case 'APPROVED':
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">
            {t('versionStatus.APPROVED')}
          </Badge>
        )
      case 'PUBLISHED':
        return (
          <Badge variant="default" className="bg-emerald-600 text-white flex items-center gap-1">
            <Lock className="h-3 w-3" /> {t('versionStatus.PUBLISHED')}
          </Badge>
        )
      case 'RETIRED':
        return (
          <Badge variant="secondary" className="bg-slate-200 text-muted-foreground">
            {t('versionStatus.RETIRED')}
          </Badge>
        )
    }
  }

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      await onCreateDraft({
        effectiveFrom: new Date(effectiveFrom).toISOString(),
        notes: notes.trim() || undefined,
      })
      setIsNewDraftOpen(false)
      setNotes('')
    } catch (err: any) {
      setErrorMsg(err.message || t('versions.errCreateDraft'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCloneVersion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cloneSourceId) return
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      await onCloneVersion(cloneSourceId, notes.trim() || undefined)
      setIsCloneOpen(false)
      setNotes('')
    } catch (err: any) {
      setErrorMsg(err.message || t('versions.errClone'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmitVersion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!targetVersionId) return
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      await onSubmitVersion(targetVersionId, notes.trim())
      setIsSubmitOpen(false)
      setNotes('')
    } catch (err: any) {
      setErrorMsg(err.message || t('versions.errSubmit'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRejectVersion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!targetVersionId) return
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      await onRejectVersion(targetVersionId, rejectionReason.trim())
      setIsRejectOpen(false)
      setRejectionReason('')
    } catch (err: any) {
      setErrorMsg(err.message || t('versions.errReject'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleApproveVersion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!targetVersionId) return
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      await onApproveVersion(targetVersionId, approvalNotes.trim() || undefined)
      setIsApproveOpen(false)
      setApprovalNotes('')
    } catch (err: any) {
      setErrorMsg(err?.message || t('versions.errApprove'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRetireVersion = async (versionId: string) => {
    setActionError(null)
    try {
      await onRetireVersion(versionId)
    } catch (err: any) {
      setActionError(err?.message || t('versions.errRetire'))
    }
  }

  const handlePublishVersion = async () => {
    if (!targetVersionId) return
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      await onPublishVersion(targetVersionId)
      setIsPublishOpen(false)
    } catch (err: any) {
      setErrorMsg(err.message || t('versions.errPublish'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Header and Actions */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            {t('versions.titleCount', { count: versions.length })}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t('versions.subtitleForList', { name: priceListName })}
          </p>
        </div>
        <PermissionGate permission="products.price_list.version.create">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setErrorMsg(null)
                setNotes('')
                setIsNewDraftOpen(true)
              }}
              className="gap-1.5 h-8"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('versions.newDraftBtn')}
            </Button>
          </div>
        </PermissionGate>
      </div>

      {actionError && (
        <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-md flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs text-destructive hover:text-destructive"
            onClick={() => setActionError(null)}
          >
            {t('common.dismiss')}
          </Button>
        </div>
      )}

      {/* Version List Cards */}
      <div className="space-y-3">
        {versions.map((ver) => {
          const isSelected = selectedVersionId === ver.id
          const isPublished = ver.status === 'PUBLISHED'
          const isDraft = ver.status === 'DRAFT'
          const isPending = ver.status === 'PENDING_APPROVAL'
          const isApproved = ver.status === 'APPROVED'

          return (
            <Card
              key={ver.id}
              className={`transition-all cursor-pointer ${
                isSelected
                  ? 'border-primary ring-1 ring-primary shadow-xs'
                  : 'hover:border-muted-foreground/30'
              }`}
              onClick={() => onSelectVersion(ver.id)}
            >
              <CardHeader className="p-4 pb-2">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base font-bold">
                        {t('versions.versionNumberTitle', { number: ver.versionNumber })}
                      </CardTitle>
                      {getStatusBadge(ver.status)}
                    </div>
                    <CardDescription className="text-xs flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-muted-foreground" />
                      {t('versions.effectiveFromPrefix', {
                        date: formatLocaleDate(ver.effectiveFrom, i18n.language),
                      })}
                    </CardDescription>
                  </div>
                  <div className="text-end text-xs font-semibold text-muted-foreground">
                    {t('versions.itemsCount', { count: ver.itemsCount ?? 0 })}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-4 pt-2">
                {ver.notes && <p className="text-xs text-muted-foreground mb-3">{ver.notes}</p>}

                {/* Lifecycle Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                  {/* Clone action (available on any version) */}
                  <PermissionGate permission="products.price_list.version.clone">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={(e) => {
                        e.stopPropagation()
                        setErrorMsg(null)
                        setNotes('')
                        setCloneSourceId(ver.id)
                        setIsCloneOpen(true)
                      }}
                    >
                      <Copy className="h-3 w-3" /> {t('versions.cloneBtn')}
                    </Button>
                  </PermissionGate>

                  {/* Draft Actions */}
                  {isDraft && (
                    <PermissionGate permission="products.price_list.version.submit">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs gap-1 text-primary hover:text-primary"
                        onClick={(e) => {
                          e.stopPropagation()
                          setErrorMsg(null)
                          setNotes('')
                          setTargetVersionId(ver.id)
                          setIsSubmitOpen(true)
                        }}
                      >
                        <Send className="h-3 w-3" /> {t('versions.submitBtn')}
                      </Button>
                    </PermissionGate>
                  )}

                  {/* Direct Publish for Draft or Approved */}
                  {(isDraft || isApproved) && (
                    <PermissionGate permission="products.price_list.version.publish">
                      <Button
                        variant="default"
                        size="sm"
                        className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700"
                        onClick={(e) => {
                          e.stopPropagation()
                          setErrorMsg(null)
                          setTargetVersionId(ver.id)
                          setIsPublishOpen(true)
                        }}
                      >
                        <Lock className="h-3 w-3" /> {t('versions.publishLockBtn')}
                      </Button>
                    </PermissionGate>
                  )}

                  {/* Pending Approval Actions */}
                  {isPending && (
                    <>
                      <PermissionGate permission="products.price_list.version.approve">
                        <Button
                          variant="default"
                          size="sm"
                          className="h-7 text-xs gap-1 bg-blue-600 hover:bg-blue-700"
                          onClick={(e) => {
                            e.stopPropagation()
                            setErrorMsg(null)
                            setApprovalNotes('')
                            setTargetVersionId(ver.id)
                            setIsApproveOpen(true)
                          }}
                        >
                          <CheckCircle className="h-3 w-3" /> {t('versions.approveBtn')}
                        </Button>
                      </PermissionGate>
                      <PermissionGate permission="products.price_list.version.reject">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1 text-destructive hover:bg-destructive/10"
                          onClick={(e) => {
                            e.stopPropagation()
                            setErrorMsg(null)
                            setRejectionReason('')
                            setTargetVersionId(ver.id)
                            setIsRejectOpen(true)
                          }}
                        >
                          <XCircle className="h-3 w-3" /> {t('versions.rejectBtn')}
                        </Button>
                      </PermissionGate>
                    </>
                  )}

                  {/* Published Version Actions */}
                  {isPublished && (
                    <PermissionGate permission="products.price_list.version.retire">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs gap-1 text-slate-500 hover:text-slate-700 ms-auto"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRetireVersion(ver.id)
                        }}
                      >
                        <Archive className="h-3 w-3" /> {t('versions.retireBtn')}
                      </Button>
                    </PermissionGate>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* New Draft Version Dialog */}
      <Dialog open={isNewDraftOpen} onOpenChange={setIsNewDraftOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <form onSubmit={handleCreateDraft}>
            <DialogHeader>
              <DialogTitle>{t('versions.newDraftTitle')}</DialogTitle>
              <DialogDescription>
                {t('versions.newDraftDesc')}
              </DialogDescription>
            </DialogHeader>

            {errorMsg && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {errorMsg}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="effectiveFrom">{t('versions.effectiveFromLabel')}</Label>
                <Input
                  id="effectiveFrom"
                  type="datetime-local"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="notes">{t('versions.notesReleaseLabel')}</Label>
                <Textarea
                  id="notes"
                  placeholder={t('versions.notesReleasePlaceholder')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsNewDraftOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('versions.creating') : t('versions.createDraftBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Clone Version Dialog */}
      <Dialog open={isCloneOpen} onOpenChange={setIsCloneOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <form onSubmit={handleCloneVersion}>
            <DialogHeader>
              <DialogTitle>{t('versions.cloneTitle')}</DialogTitle>
              <DialogDescription>
                {t('versions.cloneDesc')}
              </DialogDescription>
            </DialogHeader>

            {errorMsg && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {errorMsg}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="cloneNotes">{t('versions.cloneNotesLabel')}</Label>
                <Textarea
                  id="cloneNotes"
                  placeholder={t('versions.cloneNotesPlaceholder')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCloneOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('versions.cloning') : t('versions.cloneConfirmBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Submit for Approval Dialog */}
      <Dialog open={isSubmitOpen} onOpenChange={setIsSubmitOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <form onSubmit={handleSubmitVersion}>
            <DialogHeader>
              <DialogTitle>{t('versions.submitTitle')}</DialogTitle>
              <DialogDescription>
                {t('versions.submitDesc')}
              </DialogDescription>
            </DialogHeader>

            {errorMsg && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {errorMsg}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="submitNotes">{t('versions.submitNotesLabel')}</Label>
                <Textarea
                  id="submitNotes"
                  placeholder={t('versions.submitNotesPlaceholder')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsSubmitOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('versions.submitting') : t('versions.submitConfirmBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve Version Dialog */}
      <Dialog
        open={isApproveOpen}
        onOpenChange={(open) => {
          setIsApproveOpen(open)
          if (!open) setErrorMsg(null)
        }}
      >
        <DialogContent className="sm:max-w-[450px]">
          <form onSubmit={handleApproveVersion}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-blue-600">
                <CheckCircle className="h-5 w-5" />
                {t('versions.approveTitle')}
              </DialogTitle>
              <DialogDescription>
                {t('versions.approveDesc')}
              </DialogDescription>
            </DialogHeader>

            {errorMsg && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {errorMsg}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="approvalNotes">{t('versions.approvalNotesOptional')}</Label>
                <Textarea
                  id="approvalNotes"
                  placeholder={t('versions.approvalNotesPlaceholder')}
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsApproveOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700"
                disabled={isSubmitting}
              >
                {isSubmitting ? t('versions.approving') : t('versions.approveConfirmBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Version Dialog */}
      <Dialog open={isRejectOpen} onOpenChange={setIsRejectOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <form onSubmit={handleRejectVersion}>
            <DialogHeader>
              <DialogTitle>{t('versions.rejectTitle')}</DialogTitle>
              <DialogDescription>
                {t('versions.rejectDesc')}
              </DialogDescription>
            </DialogHeader>

            {errorMsg && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {errorMsg}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="rejectionReason">{t('versions.rejectionReasonRequired')}</Label>
                <Textarea
                  id="rejectionReason"
                  placeholder={t('versions.rejectionPlaceholder')}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={3}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsRejectOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="destructive" disabled={isSubmitting}>
                {isSubmitting ? t('versions.rejecting') : t('versions.rejectConfirmBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Publish (Atomic Lock) Confirmation Modal */}
      <Dialog open={isPublishOpen} onOpenChange={setIsPublishOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-600">
              <Lock className="h-5 w-5" />
              {t('versions.publishTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('versions.publishDesc')}
            </DialogDescription>
          </DialogHeader>

          {errorMsg && (
            <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
              {errorMsg}
            </div>
          )}

          <div className="py-3">
            <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-md text-amber-800 text-xs">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold mb-1">{t('versions.immutabilityTitle')}</p>
                <p>{t('versions.immutabilityDesc')}</p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsPublishOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={handlePublishVersion}
              disabled={isSubmitting}
            >
              {isSubmitting ? t('versions.publishing') : t('versions.publishConfirmBtn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

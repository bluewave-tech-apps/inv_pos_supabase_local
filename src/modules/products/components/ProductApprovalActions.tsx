import React, { useState } from 'react'
import {
  Send,
  CheckCircle,
  XCircle,
  Play,
  Pause,
  Archive,
  AlertTriangle,
  History,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  submitForApprovalServerFn,
  approveProductServerFn,
  rejectProductServerFn,
  activateProductServerFn,
  deactivateProductServerFn,
  archiveProductServerFn,
} from '../api/products.server'
import type { ProductDetailDto } from '../types/products.types'

interface ProductApprovalActionsProps {
  product: ProductDetailDto
  onStatusChanged: () => void
  onOpenHistory?: () => void
}

type ActionModalType =
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'ARCHIVE'
  | null

export function ProductApprovalActions({
  product,
  onStatusChanged,
  onOpenHistory,
}: ProductApprovalActionsProps) {
  const [activeModal, setActiveModal] = useState<ActionModalType>(null)
  const [modalText, setModalText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const handleOpenModal = (type: ActionModalType) => {
    setActiveModal(type)
    setModalText('')
    setActionError(null)
  }

  const handleExecuteAction = async () => {
    setIsLoading(true)
    setActionError(null)

    try {
      if (activeModal === 'SUBMIT') {
        await submitForApprovalServerFn({
          data: { productId: product.id, notes: modalText || undefined },
        })
      } else if (activeModal === 'APPROVE') {
        await approveProductServerFn({
          data: { productId: product.id, notes: modalText || undefined },
        })
      } else if (activeModal === 'REJECT') {
        await rejectProductServerFn({
          data: { productId: product.id, reason: modalText },
        })
      } else if (activeModal === 'ACTIVATE') {
        await activateProductServerFn({
          data: { productId: product.id, notes: modalText || undefined },
        })
      } else if (activeModal === 'DEACTIVATE') {
        await deactivateProductServerFn({
          data: { productId: product.id, reason: modalText || undefined },
        })
      } else if (activeModal === 'ARCHIVE') {
        await archiveProductServerFn({
          data: { productId: product.id, reason: modalText || undefined },
        })
      }

      setActiveModal(null)
      onStatusChanged()
    } catch (err: any) {
      setActionError(err.message || 'Failed to complete lifecycle action')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap">
        {/* DRAFT or REJECTED: Submit for approval or direct activate */}
        {(product.status === 'DRAFT' || product.status === 'REJECTED') && (
          <>
            <Button
              variant="default"
              size="sm"
              onClick={() => handleOpenModal('SUBMIT')}
              className="gap-1.5"
            >
              <Send className="h-4 w-4" />
              Submit for Approval
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenModal('ACTIVATE')}
              className="gap-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/20"
            >
              <Play className="h-4 w-4" />
              Activate Directly
            </Button>
          </>
        )}

        {/* PENDING_APPROVAL: Approve or Reject */}
        {product.status === 'PENDING_APPROVAL' && (
          <>
            <Button
              variant="default"
              size="sm"
              onClick={() => handleOpenModal('APPROVE')}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <CheckCircle className="h-4 w-4" />
              Approve Product
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenModal('REJECT')}
              className="gap-1.5 text-destructive hover:bg-destructive/10"
            >
              <XCircle className="h-4 w-4" />
              Reject Submission
            </Button>
          </>
        )}

        {/* ACTIVE: Deactivate */}
        {product.status === 'ACTIVE' && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOpenModal('DEACTIVATE')}
            className="gap-1.5 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/20"
          >
            <Pause className="h-4 w-4" />
            Deactivate
          </Button>
        )}

        {/* INACTIVE: Reactivate or Archive */}
        {product.status === 'INACTIVE' && (
          <>
            <Button
              variant="default"
              size="sm"
              onClick={() => handleOpenModal('ACTIVATE')}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Play className="h-4 w-4" />
              Reactivate
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenModal('ARCHIVE')}
              className="gap-1.5 text-destructive hover:bg-destructive/10"
            >
              <Archive className="h-4 w-4" />
              Permanently Archive
            </Button>
          </>
        )}

        {/* History drawer trigger button */}
        {onOpenHistory && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenHistory}
            className="gap-1.5 text-muted-foreground hover:text-foreground ml-auto"
          >
            <History className="h-4 w-4" />
            Governance Timeline
          </Button>
        )}
      </div>

      {/* Action Dialog */}
      <Dialog open={Boolean(activeModal)} onOpenChange={(open) => !open && setActiveModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {activeModal === 'SUBMIT' && 'Submit Product for Approval'}
              {activeModal === 'APPROVE' && 'Approve Product for Activation'}
              {activeModal === 'REJECT' && 'Reject Product Submission'}
              {activeModal === 'ACTIVATE' && 'Activate Product'}
              {activeModal === 'DEACTIVATE' && 'Deactivate Product'}
              {activeModal === 'ARCHIVE' && 'Permanently Archive Product'}
            </DialogTitle>
            <DialogDescription>
              {activeModal === 'SUBMIT' &&
                'Submitting will lock the product master record while governance review is underway.'}
              {activeModal === 'APPROVE' &&
                'Approval activates this product across procurement, receiving, and POS checkouts. Segregation of duties applies.'}
              {activeModal === 'REJECT' &&
                'Please document clear feedback explaining why this product submission is rejected.'}
              {activeModal === 'ACTIVATE' &&
                'Product will become active and available across all sales channels and purchasing.'}
              {activeModal === 'DEACTIVATE' &&
                'Deactivated products cannot be placed on new purchase or sales orders.'}
              {activeModal === 'ARCHIVE' &&
                'Archiving is permanent. This product cannot be reactivated and its SKU cannot be reused.'}
            </DialogDescription>
          </DialogHeader>

          {actionError && (
            <div className="p-3 text-sm rounded bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          <div className="space-y-2 py-2">
            <label className="text-xs font-semibold text-muted-foreground">
              {activeModal === 'REJECT' ? 'Rejection Reason * (Mandatory)' : 'Notes / Remarks (Optional)'}
            </label>
            <textarea
              required={activeModal === 'REJECT'}
              rows={3}
              value={modalText}
              onChange={(e) => setModalText(e.target.value)}
              placeholder={
                activeModal === 'REJECT'
                  ? 'Document required corrections...'
                  : 'Add optional reviewer notes...'
              }
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isLoading}
              onClick={() => setActiveModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isLoading || (activeModal === 'REJECT' && modalText.trim().length < 5)}
              onClick={handleExecuteAction}
              className={
                activeModal === 'REJECT' || activeModal === 'ARCHIVE'
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : ''
              }
            >
              {isLoading ? 'Processing...' : 'Confirm Action'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}


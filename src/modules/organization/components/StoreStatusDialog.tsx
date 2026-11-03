/**
 * Store Status Dialog (Activate / Deactivate Confirmation Modal)
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from 'react'
import { AlertTriangle, CheckCircle, PowerOff, ShieldCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { StoreStatusInput } from '../types/store.types'

export interface StoreStatusDialogProps {
  isOpen: boolean
  storeName: string
  storeCode: string
  currentIsActive: boolean
  onClose: () => void
  onConfirm: (input: StoreStatusInput) => Promise<void>
  isLoading?: boolean
}

export const StoreStatusDialog: React.FC<StoreStatusDialogProps> = ({
  isOpen,
  storeName,
  storeCode,
  currentIsActive,
  onClose,
  onConfirm,
  isLoading = false,
}) => {
  const nextIsActive = !currentIsActive
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (reason.trim().length < 5) {
      setError('Please provide a mandatory operational reason (at least 5 characters).')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      await onConfirm({
        isActive: nextIsActive,
        reason: reason.trim(),
      })
      onClose()
      setReason('')
    } catch (err: any) {
      setError(err.message || 'Failed to update store status')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {nextIsActive ? (
              <CheckCircle className="h-5 w-5 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            )}
            <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
              {nextIsActive ? 'Reactivate Store Outlet' : 'Deactivate Store Outlet'}
            </h3>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-2">
          <p>
            You are about to{' '}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {nextIsActive ? 'reactivate' : 'deactivate'}
            </strong>{' '}
            store{' '}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {storeName} ({storeCode})
            </strong>
            .
          </p>

          {!nextIsActive && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-800 dark:text-amber-300 space-y-1">
              <p className="font-semibold">Operational Guardrails Active:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                <li>Pre-flight checks will verify no in-flight customer orders are open.</li>
                <li>POS cashiers and online orders will be immediately blocked from this outlet.</li>
                <li>Historical transactions, audit records, and warehouse links remain fully preserved.</li>
              </ul>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Operational Justification (Mandatory) *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                nextIsActive
                  ? 'e.g. Renovation finished; ready to resume retail sales.'
                  : 'e.g. Seasonal store closure / scheduled renovation.'
              }
              className="w-full text-xs p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSubmitting || isLoading}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || isLoading || reason.trim().length < 5}
              className={
                nextIsActive
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }
            >
              {isSubmitting || isLoading
                ? 'Processing...'
                : nextIsActive
                  ? 'Confirm Reactivation'
                  : 'Confirm Deactivation'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}


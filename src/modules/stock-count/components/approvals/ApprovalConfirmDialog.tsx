/**
 * Stock Count Approval Confirmation Dialog Component
 * Displays financial GL impact summary and authorizes atomic adjustment posting.
 * Feature: 019-stock-count-management (T056)
 */

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, CheckCircle, ShieldAlert, Loader2 } from 'lucide-react';
import type { ApprovalQueueItem } from './CountApprovalQueue';

interface ApprovalConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  session: ApprovalQueueItem | null;
  onApproveAndPost: (sessionId: string, notes: string) => Promise<void>;
  onReject: (sessionId: string, reason: string) => Promise<void>;
  isLoading?: boolean;
}

export function ApprovalConfirmDialog({
  isOpen,
  onClose,
  session,
  onApproveAndPost,
  onReject,
  isLoading = false,
}: ApprovalConfirmDialogProps) {
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState<'APPROVE' | 'REJECT'>('APPROVE');

  if (!session) return null;

  const handleAction = async () => {
    if (mode === 'APPROVE') {
      await onApproveAndPost(session.id, notes);
    } else {
      if (!notes.trim()) return;
      await onReject(session.id, notes);
    }
    setNotes('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mode === 'APPROVE' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600" />
            )}
            {mode === 'APPROVE' ? 'Authorize Stock Count & Adjustments' : 'Reject Count Session'}
          </DialogTitle>
          <DialogDescription>
            Session: <span className="font-mono font-medium">{session.sessionNumber}</span> ({session.warehouseName})
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Financial GL Impact Card */}
          <div className="p-4 rounded-lg bg-muted/40 border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground uppercase font-semibold">
                Financial Adjustment Impact
              </span>
              <Badge variant="outline">{session.countType}</Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="p-2 bg-background rounded border">
                <span className="text-xs text-muted-foreground block">Total Discrepancy</span>
                <span className="font-mono font-bold text-sm text-foreground">
                  {session.totalDiscrepancyValue}
                </span>
              </div>
              <div className="p-2 bg-background rounded border">
                <span className="text-xs text-muted-foreground block">Shortage Lines</span>
                <span className="font-mono font-bold text-sm text-red-600">
                  {session.shortageLinesCount}
                </span>
              </div>
              <div className="p-2 bg-background rounded border">
                <span className="text-xs text-muted-foreground block">Surplus Lines</span>
                <span className="font-mono font-bold text-sm text-emerald-600">
                  {session.surplusLinesCount}
                </span>
              </div>
            </div>
          </div>

          {mode === 'APPROVE' ? (
            <div className="p-3 bg-amber-500/10 border border-amber-200 rounded-md flex gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <span>
                Approving this count will automatically write an immutable <strong>STOCK_ADJUSTMENT</strong> ledger transaction, update on-hand balances, and release operational locks.
              </span>
            </div>
          ) : (
            <div className="p-3 bg-red-500/10 border border-red-200 rounded-md flex gap-2.5 text-xs text-red-800 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span>
                Rejecting will return this session to <strong>RECOUNTING</strong> status. A clear rejection reason is required.
              </span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="approval-notes">
              {mode === 'APPROVE' ? 'Approval Notes (Optional)' : 'Rejection Reason *'}
            </Label>
            <Textarea
              id="approval-notes"
              placeholder={
                mode === 'APPROVE'
                  ? 'Add any audit remarks or reference comments...'
                  : 'Specify why this count was rejected (e.g. rack 4 skipped, recounts required)...'
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between w-full">
          <div className="flex gap-2">
            {mode === 'APPROVE' ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={() => setMode('REJECT')}
                disabled={isLoading}
              >
                Switch to Reject
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-primary hover:bg-muted"
                onClick={() => setMode('APPROVE')}
                disabled={isLoading}
              >
                Switch to Approve
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={mode === 'APPROVE' ? 'default' : 'destructive'}
              size="sm"
              onClick={handleAction}
              disabled={isLoading || (mode === 'REJECT' && !notes.trim())}
            >
              {isLoading && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              {mode === 'APPROVE' ? 'Approve & Post' : 'Confirm Rejection'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Count Session Action Bar Component
 * Displays available lifecycle transitions and action buttons based on session status.
 * Feature: 019-stock-count-management (T017)
 */

import React, { useState } from 'react';
import type { StockCountSessionStatus } from '../../types/stock-count.types';
import { Button } from '@/components/ui/button';
import {
  Play,
  Pause,
  CheckCircle,
  FileCheck,
  XCircle,
  AlertOctagon,
  Eye,
  ScanBarcode,
} from 'lucide-react';

interface CountSessionActionBarProps {
  sessionId: string;
  status: StockCountSessionStatus;
  lockStatus?: 'ACTIVE' | 'RELEASED' | 'NONE';
  onTransition: (targetStatus: StockCountSessionStatus, reason: string) => Promise<void>;
  onExecuteCount?: () => void;
  onReviewVariances?: () => void;
  onEmergencyRelease?: () => void;
  isLoading?: boolean;
}

export const CountSessionActionBar: React.FC<CountSessionActionBarProps> = ({
  status,
  lockStatus,
  onTransition,
  onExecuteCount,
  onReviewVariances,
  onEmergencyRelease,
  isLoading = false,
}) => {
  const [reasonModalOpen, setReasonModalOpen] = useState(false);
  const [pendingTargetStatus, setPendingTargetStatus] = useState<StockCountSessionStatus | null>(null);
  const [transitionReason, setTransitionReason] = useState('');

  const initiateTransition = (target: StockCountSessionStatus, defaultReason?: string) => {
    if (defaultReason) {
      onTransition(target, defaultReason);
    } else {
      setPendingTargetStatus(target);
      setTransitionReason('');
      setReasonModalOpen(true);
    }
  };

  const confirmModalTransition = async () => {
    if (!pendingTargetStatus || !transitionReason.trim()) return;
    await onTransition(pendingTargetStatus, transitionReason.trim());
    setReasonModalOpen(false);
    setPendingTargetStatus(null);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-card border rounded-lg shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-muted-foreground">Session Lifecycle Actions:</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* DRAFT -> RELEASED */}
          {status === 'DRAFT' && (
            <Button
              size="sm"
              onClick={() => initiateTransition('RELEASED', 'Count session released and baseline snapshot locked')}
              disabled={isLoading}
              className="bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" /> Release Count & Activate Lock
            </Button>
          )}

          {/* RELEASED -> IN_PROGRESS */}
          {status === 'RELEASED' && (
            <>
              {onExecuteCount && (
                <Button
                  size="sm"
                  variant="default"
                  onClick={onExecuteCount}
                  disabled={isLoading}
                  className="flex items-center gap-1.5"
                >
                  <ScanBarcode className="w-4 h-4" /> Open Barcode Scanner
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => initiateTransition('IN_PROGRESS', 'Counters actively recording floor quantities')}
                disabled={isLoading}
                className="flex items-center gap-1.5"
              >
                <Play className="w-4 h-4" /> Mark In Progress
              </Button>
            </>
          )}

          {/* IN_PROGRESS -> PAUSED or COUNT_COMPLETED */}
          {status === 'IN_PROGRESS' && (
            <>
              {onExecuteCount && (
                <Button
                  size="sm"
                  variant="default"
                  onClick={onExecuteCount}
                  disabled={isLoading}
                  className="flex items-center gap-1.5"
                >
                  <ScanBarcode className="w-4 h-4" /> Open Barcode Scanner
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => initiateTransition('PAUSED')}
                disabled={isLoading}
                className="flex items-center gap-1.5"
              >
                <Pause className="w-4 h-4" /> Pause Count
              </Button>
              <Button
                size="sm"
                onClick={() => initiateTransition('COUNT_COMPLETED', 'All physical stock scanned and recorded')}
                disabled={isLoading}
                className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
              >
                <CheckCircle className="w-4 h-4" /> Complete Floor Count
              </Button>
            </>
          )}

          {/* PAUSED -> Resume */}
          {status === 'PAUSED' && (
            <Button
              size="sm"
              onClick={() => initiateTransition('IN_PROGRESS', 'Resumed count operations')}
              disabled={isLoading}
              className="bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" /> Resume Count
            </Button>
          )}

          {/* COUNT_COMPLETED -> UNDER_REVIEW */}
          {status === 'COUNT_COMPLETED' && (
            <>
              {onReviewVariances && (
                <Button
                  size="sm"
                  variant="default"
                  onClick={onReviewVariances}
                  disabled={isLoading}
                  className="flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" /> Review Variances
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => initiateTransition('UNDER_REVIEW', 'Initiating variance reconciliation review')}
                disabled={isLoading}
                className="flex items-center gap-1.5"
              >
                <FileCheck className="w-4 h-4" /> Start Variance Review
              </Button>
            </>
          )}

          {/* UNDER_REVIEW -> PENDING_APPROVAL */}
          {status === 'UNDER_REVIEW' && (
            <>
              {onReviewVariances && (
                <Button
                  size="sm"
                  variant="default"
                  onClick={onReviewVariances}
                  disabled={isLoading}
                  className="flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" /> Review Discrepancies
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => initiateTransition('PENDING_APPROVAL', 'Variances reviewed and submitted for formal approval')}
                disabled={isLoading}
                className="bg-purple-600 hover:bg-purple-700 text-white flex items-center gap-1.5"
              >
                <FileCheck className="w-4 h-4" /> Submit for Approval
              </Button>
            </>
          )}

          {/* Emergency Lock Release button if lock is active */}
          {lockStatus === 'ACTIVE' && onEmergencyRelease && (
            <Button
              size="sm"
              variant="outline"
              onClick={onEmergencyRelease}
              disabled={isLoading}
              className="text-destructive border-destructive/40 hover:bg-destructive/10 flex items-center gap-1.5"
            >
              <AlertOctagon className="w-4 h-4" /> Emergency Release Lock
            </Button>
          )}

          {/* Cancel button if session can be cancelled */}
          {(status === 'DRAFT' || status === 'SCHEDULED' || status === 'RELEASED' || status === 'PAUSED') && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => initiateTransition('CANCELLED')}
              disabled={isLoading}
              className="text-muted-foreground hover:text-destructive flex items-center gap-1"
            >
              <XCircle className="w-4 h-4" /> Cancel Session
            </Button>
          )}
        </div>
      </div>

      {/* Mandatory Reason Modal for manual status changes */}
      {reasonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card p-6 rounded-lg max-w-md w-full shadow-lg border space-y-4">
            <h3 className="text-base font-semibold text-foreground">
              Transition Session to {pendingTargetStatus}
            </h3>
            <p className="text-sm text-muted-foreground">
              Please enter an audit reason for this status change. This will be permanently recorded in the immutable audit trail.
            </p>
            <textarea
              className="w-full p-2.5 text-sm bg-background border border-input rounded-md"
              rows={3}
              placeholder="Mandatory reason for this transition..."
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReasonModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={transitionReason.trim().length < 3 || isLoading}
                onClick={confirmModalTransition}
              >
                Confirm Transition
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

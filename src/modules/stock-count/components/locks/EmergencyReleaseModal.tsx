/**
 * Emergency Lock Release Modal Component
 * Enforces mandatory audit justification before unlocking active count warehouses.
 * Feature: 019-stock-count-management (T028)
 */

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AlertOctagon, ShieldAlert, CheckCircle2 } from 'lucide-react';
import type { EmergencyLockReleaseInput } from '../../schemas/count-lock.schema';

interface EmergencyReleaseModalProps {
  isOpen: boolean;
  lockId: string;
  sessionId: string;
  warehouseName: string;
  sessionNumber: string;
  onClose: () => void;
  onConfirm: (input: EmergencyLockReleaseInput) => Promise<void>;
  isLoading?: boolean;
}

export const EmergencyReleaseModal: React.FC<EmergencyReleaseModalProps> = ({
  isOpen,
  lockId,
  sessionId,
  warehouseName,
  sessionNumber,
  onClose,
  onConfirm,
  isLoading = false,
}) => {
  const [reason, setReason] = useState('');
  const [emergencyNotes, setEmergencyNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 10) {
      setError('Comprehensive audit reason of at least 10 characters is mandatory.');
      return;
    }

    try {
      setError(null);
      await onConfirm({
        lockId,
        sessionId,
        reason: reason.trim(),
        emergencyNotes: emergencyNotes.trim() || undefined,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to execute emergency lock release');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="bg-card border border-destructive/30 rounded-lg max-w-lg w-full shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-destructive/15 text-destructive rounded-full">
            <AlertOctagon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">Emergency Scope Lock Release</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Releasing lock for <span className="font-semibold text-foreground">{warehouseName}</span> ({sessionNumber}).
            </p>
          </div>
        </div>

        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-md text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            <strong>Audit Warning:</strong> Emergency override will immediately unlock POS sales and fulfillment dispatches.
            This action creates an immutable security audit event reviewed by external auditors.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-2.5 bg-destructive/15 border border-destructive/30 text-destructive text-xs rounded-md">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="reason" className="text-sm font-medium">
              Mandatory Justification Reason *
            </Label>
            <textarea
              id="reason"
              rows={3}
              required
              className="w-full p-2.5 bg-background border border-input rounded-md text-sm"
              placeholder="State the operational emergency or managerial authorization justifying release..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">Minimum 10 characters required.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emergencyNotes" className="text-sm font-medium">
              Additional Forensic / Incident Notes
            </Label>
            <textarea
              id="emergencyNotes"
              rows={2}
              className="w-full p-2.5 bg-background border border-input rounded-md text-sm"
              placeholder="Optional incident ticket reference, supervisor approval code, or incident details..."
              value={emergencyNotes}
              onChange={(e) => setEmergencyNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={isLoading || reason.trim().length < 10}
              className="flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isLoading ? 'Releasing Lock...' : 'Confirm Emergency Release'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

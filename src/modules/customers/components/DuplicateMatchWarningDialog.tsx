import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import type { DuplicateCheckResult } from '../types/customer.types';

interface DuplicateMatchWarningDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  duplicateResult: DuplicateCheckResult | null;
  onOverrideConfirm: (reason: string) => void;
  isSubmitting?: boolean;
}

export function DuplicateMatchWarningDialog({
  open,
  onOpenChange,
  duplicateResult,
  onOverrideConfirm,
  isSubmitting,
}: DuplicateMatchWarningDialogProps) {
  const { t } = useTranslation('customers');
  const [reason, setReason] = useState('');

  if (!duplicateResult) return null;

  const isBlocked = duplicateResult.blockingFields.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle
              className={`h-5 w-5 ${isBlocked ? 'text-destructive' : 'text-amber-500'}`}
            />
            {isBlocked ? 'Duplicate Customer Blocked' : 'Potential Duplicate Customer Detected'}
          </DialogTitle>
          <DialogDescription>
            {isBlocked
              ? `Creation/update is blocked because matching records exist for: ${duplicateResult.blockingFields.join(', ')}.`
              : `Matching records were found for: ${duplicateResult.warningFields.join(', ')}. Review existing profiles or provide an override reason.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 max-h-[220px] overflow-y-auto">
          {duplicateResult.matches.map((m) => (
            <div
              key={m.customerId}
              className="rounded-md border p-3 flex items-center justify-between gap-2 text-sm"
            >
              <div>
                <div className="font-medium">{m.displayName}</div>
                <div className="text-xs font-mono text-muted-foreground">
                  {m.customerCode} · {m.customerType} · {m.status}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {m.matchedFields.map((f) => (
                  <Badge key={f} variant={m.policy === 'BLOCK' ? 'destructive' : 'secondary'}>
                    {f}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>

        {!isBlocked && (
          <PermissionGate permission="customers.duplicates.override">
            <div className="space-y-1.5 pt-2">
              <Label htmlFor="dup-override-reason">Override Reason (Required)</Label>
              <Textarea
                id="dup-override-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why a separate customer profile is required..."
                rows={2}
              />
            </div>
          </PermissionGate>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('actions.cancel', 'Cancel')}
          </Button>
          {!isBlocked && (
            <PermissionGate permission="customers.duplicates.override">
              <Button
                type="button"
                disabled={reason.trim().length < 3 || isSubmitting}
                onClick={() => onOverrideConfirm(reason.trim())}
              >
                {t('actions.overrideDuplicate', 'Override & Save')}
              </Button>
            </PermissionGate>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

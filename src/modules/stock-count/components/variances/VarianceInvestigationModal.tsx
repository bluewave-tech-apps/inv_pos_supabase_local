/**
 * Variance Investigation Modal
 * Allows supervisors to log root cause findings and categorize discrepancies.
 * Feature: 019-stock-count-management (T049)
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import type { LogVarianceInvestigationInput } from '../../schemas/count-recount.schema';
import { Search, Loader2 } from 'lucide-react';

interface VarianceInvestigationModalProps {
  isOpen: boolean;
  onClose: () => void;
  varianceId: string;
  itemCode: string;
  productName: string;
  currentNotes?: string | null;
  currentStatus?: string;
  onSubmit: (data: LogVarianceInvestigationInput) => Promise<void>;
  isLoading?: boolean;
}

export function VarianceInvestigationModal({
  isOpen,
  onClose,
  varianceId,
  itemCode,
  productName,
  currentNotes,
  currentStatus = 'INVESTIGATING',
  onSubmit,
  isLoading = false,
}: VarianceInvestigationModalProps) {
  const [investigationStatus, setInvestigationStatus] = useState<any>(
    currentStatus || 'INVESTIGATING'
  );
  const [investigationNotes, setInvestigationNotes] = useState(currentNotes || '');
  const [resolutionReason, setResolutionReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!investigationNotes.trim()) return;

    await onSubmit({
      varianceId,
      investigationStatus,
      investigationNotes,
      resolutionReason: resolutionReason || undefined,
    });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Search className="w-5 h-5 text-primary" />
            Log Variance Investigation
          </DialogTitle>
          <DialogDescription>
            Document root causes for discrepancy on {productName} ({itemCode}).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="inv-status">Investigation Status / Category</Label>
            <Select value={investigationStatus} onValueChange={setInvestigationStatus}>
              <SelectTrigger id="inv-status">
                <SelectValue placeholder="Select outcome category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INVESTIGATING">Under Investigation</SelectItem>
                <SelectItem value="RESOLVED_NORMAL">Resolved - Normal Variance (Counting Error)</SelectItem>
                <SelectItem value="RESOLVED_SHRINKAGE">Resolved - Confirmed Shrinkage / Theft</SelectItem>
                <SelectItem value="RESOLVED_DATA_ERROR">Resolved - Upstream Data / Entry Error</SelectItem>
                <SelectItem value="PENDING">Pending Review</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="inv-notes">Investigation Findings *</Label>
            <Textarea
              id="inv-notes"
              placeholder="Detail findings: e.g. checked secondary rack, inspected damaged goods shelf, reviewed CCTV..."
              className="resize-none"
              rows={3}
              value={investigationNotes}
              onChange={(e) => setInvestigationNotes(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="inv-reason">Resolution Summary (Optional)</Label>
            <Input
              id="inv-reason"
              placeholder="Brief resolution tag e.g. Supplier mislabel found in bin B2"
              value={resolutionReason}
              onChange={(e) => setResolutionReason(e.target.value)}
            />
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !investigationNotes.trim()}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Findings
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * PO Revision History Modal & Snapshot Viewer
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/PORevisionHistoryModal
 */

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { History, FileText, Calendar, User, ArrowRight } from 'lucide-react';

interface PORevisionItem {
  id: string;
  revisionNumber: number;
  snapshotJson: any;
  revisionReason: string;
  revisedByName: string | null;
  createdAt: string;
}

interface PORevisionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  revisions: PORevisionItem[];
  poNumber: string;
}

export const PORevisionHistoryModal: React.FC<PORevisionHistoryModalProps> = ({
  isOpen,
  onClose,
  revisions,
  poNumber,
}) => {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <History className="h-5 w-5 text-primary" />
            Revision Audit Trail: {poNumber}
          </DialogTitle>
          <DialogDescription>
            Historical version snapshots archived whenever terms of this Purchase Order were
            modified post-approval.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {revisions.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground border rounded-lg">
              No previous revisions archived. This is the initial approved version (Rev 1).
            </div>
          ) : (
            revisions.map((rev) => {
              const snap = rev.snapshotJson || {};
              const snapLines = snap.lines || [];

              return (
                <div
                  key={rev.id}
                  className="p-4 rounded-lg border bg-card shadow-sm space-y-3"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-xs">
                        Revision #{rev.revisionNumber} Snapshot
                      </Badge>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(rev.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="text-xs font-mono font-bold text-foreground">
                      Grand Total: {Number(snap.grandTotal || 0).toFixed(2)} EGP
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Reason for change:</span>{' '}
                    <span className="italic">"{rev.revisionReason}"</span>
                  </div>

                  {rev.revisedByName && (
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <User className="h-3 w-3" /> Revised By: {rev.revisedByName}
                    </div>
                  )}

                  {/* Lines Snapshot Summary */}
                  <div className="pt-2 border-t">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      Lines Snapshot ({snapLines.length} items)
                    </div>
                    <div className="max-h-32 overflow-y-auto rounded border divide-y text-xs font-mono">
                      {snapLines.map((l: any, idx: number) => (
                        <div
                          key={idx}
                          className="p-1.5 px-2 flex justify-between items-center bg-muted/20"
                        >
                          <span>Line #{l.lineNumber}</span>
                          <span>
                            Qty: {l.orderedQuantity} @ {Number(l.unitPrice).toFixed(2)}
                          </span>
                          <span className="font-semibold">
                            {Number(l.lineTotal).toFixed(2)} EGP
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};


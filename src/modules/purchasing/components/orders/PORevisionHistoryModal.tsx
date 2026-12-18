/**
 * PO Revision History Modal & Snapshot Viewer
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/PORevisionHistoryModal
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime } from '@/lib/i18n/format';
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
  const { t, i18n } = useTranslation('purchasing');
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <History className="h-5 w-5 text-primary" />
            {t('orders.revisionModalTitle', { poNumber })}
          </DialogTitle>
          <DialogDescription>
            {t('orders.revisionModalDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {revisions.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground border rounded-lg">
              {t('orders.revisionEmpty')}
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
                        {t('orders.revisionBadge', { rev: rev.revisionNumber })}
                      </Badge>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatLocaleDateTime(rev.createdAt, i18n.language)}
                      </span>
                    </div>

                    <div className="text-xs font-mono font-bold text-foreground">
                      {t('orders.revisionGrandTotal', { amount: Number(snap.grandTotal || 0).toFixed(2) })}
                    </div>
                  </div>

                  <div className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{t('orders.revisionReasonLabel')}</span>{' '}
                    <span className="italic">"{rev.revisionReason}"</span>
                  </div>

                  {rev.revisedByName && (
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <User className="h-3 w-3" /> {t('orders.revisedBy', { name: rev.revisedByName })}
                    </div>
                  )}

                  {/* Lines Snapshot Summary */}
                  <div className="pt-2 border-t">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      {t('orders.linesSnapshotTitle', { count: snapLines.length })}
                    </div>
                    <div className="max-h-32 overflow-y-auto rounded border divide-y text-xs font-mono">
                      {snapLines.map((l: any, idx: number) => (
                        <div
                          key={idx}
                          className="p-1.5 px-2 flex justify-between items-center bg-muted/20"
                        >
                          <span>{t('orders.lineNumberLabel', { num: l.lineNumber })}</span>
                          <span>
                            {t('orders.qtyAtPrice', {
                              qty: l.orderedQuantity,
                              price: Number(l.unitPrice).toFixed(2),
                            })}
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


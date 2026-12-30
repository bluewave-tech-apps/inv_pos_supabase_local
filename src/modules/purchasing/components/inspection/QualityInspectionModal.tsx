/**
 * Quality Inspection & 5-Way Classification Modal
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/inspection/QualityInspectionModal
 */

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Boxes,
} from 'lucide-react';
import {
  validateFiveWayReconciliation,
  type QualityInspectionInput,
  type QualityInspectionSeverity,
  type QualityInspectionAction,
} from '../../schemas/quality-inspection.schema';

interface QualityInspectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  lineData: {
    purchaseReceiptLineId: string;
    productName: string;
    sku: string;
    inspectedQuantity: string; // total base quantity delivered
    initialAccepted?: string;
    initialDamagedStock?: string;
    initialDamagedRejected?: string;
    initialRejected?: string;
    initialQuarantine?: string;
  } | null;
  onSubmit: (data: QualityInspectionInput) => Promise<void> | void;
  isSubmitting?: boolean;
}

export const QualityInspectionModal: React.FC<QualityInspectionModalProps> = ({
  isOpen,
  onClose,
  lineData,
  onSubmit,
  isSubmitting = false,
}) => {
  const { t, i18n } = useTranslation('purchasing');
  const [accepted, setAccepted] = useState('0.0000');
  const [damagedStock, setDamagedStock] = useState('0.0000');
  const [damagedRejected, setDamagedRejected] = useState('0.0000');
  const [rejected, setRejected] = useState('0.0000');
  const [quarantine, setQuarantine] = useState('0.0000');
  const [defectReasonCode, setDefectReasonCode] = useState('TRANSIT_DAMAGE');
  const [severity, setSeverity] = useState<QualityInspectionSeverity>('MINOR');
  const [actionTaken, setActionTaken] = useState<QualityInspectionAction>('ACCEPT_ALL');
  const [notes, setNotes] = useState('');

  // Sync state when lineData changes
  useEffect(() => {
    if (lineData) {
      setAccepted(lineData.initialAccepted || lineData.inspectedQuantity || '0.0000');
      setDamagedStock(lineData.initialDamagedStock || '0.0000');
      setDamagedRejected(lineData.initialDamagedRejected || '0.0000');
      setRejected(lineData.initialRejected || '0.0000');
      setQuarantine(lineData.initialQuarantine || '0.0000');
      setNotes('');
    }
  }, [lineData]);

  if (!lineData) return null;

  // Real-time reconciliation calculation
  const totalInspected = lineData.inspectedQuantity;
  let reconResult;
  try {
    reconResult = validateFiveWayReconciliation({
      receivedBaseQuantity: totalInspected,
      acceptedBaseQuantity: accepted || '0',
      damagedStockBaseQuantity: damagedStock || '0',
      damagedRejectedBaseQuantity: damagedRejected || '0',
      rejectedBaseQuantity: rejected || '0',
      quarantineBaseQuantity: quarantine || '0',
    });
  } catch {
    reconResult = { isValid: false, discrepancy: null, error: t('inspection.invalidNumericInput') };
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconResult.isValid) return;

    await onSubmit({
      purchaseReceiptLineId: lineData.purchaseReceiptLineId,
      inspectedQuantity: totalInspected,
      acceptedQuantity: accepted,
      damagedStockQuantity: damagedStock,
      damagedRejectedQuantity: damagedRejected,
      rejectedQuantity: rejected,
      quarantineQuantity: quarantine,
      defectReasonCode,
      severity,
      actionTaken,
      inspectionNotes: notes || undefined,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            {t('inspection.modalTitle', 'Quality Inspection & Defect Classification')}
          </DialogTitle>
          <DialogDescription>
            {t('inspection.modalDescription', 'Classify inspected delivery into 5 inventory and disposition buckets with strict mathematical reconciliation.')}
          </DialogDescription>
        </DialogHeader>

        {/* Item Info Banner */}
        <div className="p-3 bg-muted/50 rounded-lg flex justify-between items-center text-sm border">
          <div>
            <div className="font-semibold text-foreground">{lineData.productName}</div>
            <div className="text-xs text-muted-foreground">{t('common.sku')}: {lineData.sku}</div>
          </div>
          <div className="text-end">
            <div className="text-xs text-muted-foreground">{t('inspection.deliveredBaseQty', 'Delivered Base Qty')}</div>
            <div className="font-mono font-bold text-base text-primary">
              {formatLocaleNumber(totalInspected, i18n.language, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 4,
              })}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 5-Way Defect Classification Matrix */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Boxes className="h-3.5 w-3.5" /> {t('inspection.fiveWayBreakdown')}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {/* 1. Accepted */}
              <div className="p-2.5 rounded-md border bg-emerald-500/5 border-emerald-500/20 space-y-1">
                <label className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {t('inspection.bucketAccepted')}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={accepted}
                  onChange={(e) => setAccepted(e.target.value)}
                  className="h-8 font-mono text-sm text-end bg-background"
                />
              </div>

              {/* 2. Damaged Stock */}
              <div className="p-2.5 rounded-md border bg-amber-500/5 border-amber-500/20 space-y-1">
                <label className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {t('inspection.bucketDamagedStock')}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={damagedStock}
                  onChange={(e) => setDamagedStock(e.target.value)}
                  className="h-8 font-mono text-sm text-end bg-background"
                />
              </div>

              {/* 3. Damaged Rejected */}
              <div className="p-2.5 rounded-md border bg-red-500/5 border-red-500/20 space-y-1">
                <label className="text-xs font-medium text-red-700 dark:text-red-400">
                  {t('inspection.bucketDamagedRejected')}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={damagedRejected}
                  onChange={(e) => setDamagedRejected(e.target.value)}
                  className="h-8 font-mono text-sm text-end bg-background"
                />
              </div>

              {/* 4. Rejected */}
              <div className="p-2.5 rounded-md border bg-rose-500/5 border-rose-500/20 space-y-1">
                <label className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {t('inspection.bucketCommercialRejected')}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={rejected}
                  onChange={(e) => setRejected(e.target.value)}
                  className="h-8 font-mono text-sm text-end bg-background"
                />
              </div>

              {/* 5. Quarantine */}
              <div className="p-2.5 rounded-md border bg-purple-500/5 border-purple-500/20 space-y-1">
                <label className="text-xs font-medium text-purple-700 dark:text-purple-400">
                  {t('inspection.bucketQuarantine')}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={quarantine}
                  onChange={(e) => setQuarantine(e.target.value)}
                  className="h-8 font-mono text-sm text-end bg-background"
                />
              </div>

              {/* Reconciliation Status Badge */}
              <div className="p-2.5 rounded-md border flex flex-col justify-center items-center gap-1 text-center bg-card">
                <span className="text-[11px] text-muted-foreground font-medium">
                  {t('inspection.reconciliationStatus')}
                </span>
                {reconResult.isValid ? (
                  <Badge
                    variant="outline"
                    className="bg-emerald-500/10 text-emerald-600 border-emerald-300 gap-1 text-xs"
                  >
                    <CheckCircle2 className="h-3 w-3" /> {t('inspection.balanced')}
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="bg-destructive/10 text-destructive border-destructive/30 gap-1 text-xs"
                  >
                    <AlertTriangle className="h-3 w-3" /> {t('inspection.discrepancy')}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Classification Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                {t('inspection.damageTypesTitle')}
              </label>
              <select
                className="w-full h-8 px-2 rounded-md border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                value={defectReasonCode}
                onChange={(e) => setDefectReasonCode(e.target.value)}
              >
                <option value="TRANSIT_DAMAGE">{t('inspection.transitDamage')}</option>
                <option value="EXPIRED_CLOSE_EXPIRY">{t('inspection.expiredClose')}</option>
                <option value="PACKAGING_COMPROMISED">{t('inspection.brokenPackaging')}</option>
                <option value="WRONG_SPECIFICATION">{t('inspection.wrongSpecification')}</option>
                <option value="POOR_QUALITY">{t('inspection.substandardWork')}</option>
                <option value="CONTAMINATED">{t('inspection.contaminated')}</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                {t('inspection.severityTitle')}
              </label>
              <select
                className="w-full h-8 px-2 rounded-md border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as QualityInspectionSeverity)}
              >
                <option value="MINOR">{t('inspection.severityMinor')}</option>
                <option value="MAJOR">{t('inspection.severityMajor')}</option>
                <option value="CRITICAL">{t('inspection.severityCritical')}</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                {t('inspection.dispositionTitle')}
              </label>
              <select
                className="w-full h-8 px-2 rounded-md border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value as QualityInspectionAction)}
              >
                <option value="ACCEPT_ALL">{t('inspection.actionAcceptPrime')}</option>
                <option value="SEGREGATE_SCRAP">{t('inspection.actionSegregateScrap')}</option>
                <option value="VENDOR_RETURN">{t('inspection.actionRtv')}</option>
                <option value="QUARANTINE_HOLD">{t('inspection.actionQuarantine')}</option>
                <option value="REJECT_ALL">{t('inspection.actionRejectEntire')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block flex items-center gap-1">
              <FileText className="h-3 w-3" /> {t('inspection.notesLabel')}
            </label>
            <Input
              placeholder={t('inspection.notesPlaceholder')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!reconResult.isValid || isSubmitting}
              className="gap-1.5"
            >
              <ShieldCheck className="h-4 w-4" />
              {isSubmitting ? t('inspection.recording') : t('inspection.certifyAndSave')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};


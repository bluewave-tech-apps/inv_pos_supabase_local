/**
 * Fulfillment Configuration Settings Form
 * Feature: 020-fulfillment-shipment-management
 * Task: T075
 * @module modules/fulfillment/components/settings/FulfillmentSettingsForm
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Settings,
  ShieldCheck,
  Package,
  Truck,
  CheckCircle2,
  FileCheck2,
  Save,
} from 'lucide-react';
import type { UpdateFulfillmentSettingsRequest } from '../../schemas/fulfillment-settings.schema';

interface FulfillmentSettingsFormProps {
  initialSettings: any;
  isLoading?: boolean;
  onSave: (settings: UpdateFulfillmentSettingsRequest) => Promise<void>;
}

export const FulfillmentSettingsForm: React.FC<FulfillmentSettingsFormProps> = ({
  initialSettings,
  isLoading = false,
  onSave,
}) => {
  const { t } = useTranslation('fulfillment');
  const [allowPartialFulfillment, setAllowPartialFulfillment] = useState(
    initialSettings?.allowPartialFulfillment ?? true
  );
  const [autoAllocateOnConfirmation, setAutoAllocateOnConfirmation] = useState(
    initialSettings?.autoAllocateOnConfirmation ?? true
  );
  const [requireQualityInspection, setRequireQualityInspection] = useState(
    initialSettings?.requireQualityInspection ?? false
  );
  const [requireMultiPackagePacking, setRequireMultiPackagePacking] = useState(
    initialSettings?.requireMultiPackagePacking ?? false
  );
  const [requireDeliveryReview, setRequireDeliveryReview] = useState(
    initialSettings?.requireDeliveryReview ?? false
  );
  const [podRequireRecipientName, setPodRequireRecipientName] = useState(
    initialSettings?.podRequireRecipientName ?? true
  );
  const [podRequireSignature, setPodRequireSignature] = useState(
    initialSettings?.podRequireSignature ?? false
  );
  const [podRequirePhoto, setPodRequirePhoto] = useState(
    initialSettings?.podRequirePhoto ?? false
  );
  const [podRequireOtp, setPodRequireOtp] = useState(
    initialSettings?.podRequireOtp ?? false
  );
  const [podAllowManualConfirmation, setPodAllowManualConfirmation] = useState(
    initialSettings?.podAllowManualConfirmation ?? true
  );
  const [fleetbaseEnabled, setFleetbaseEnabled] = useState(
    initialSettings?.fleetbaseEnabled ?? false
  );
  const [fleetbaseAutoDispatch, setFleetbaseAutoDispatch] = useState(
    initialSettings?.fleetbaseAutoDispatch ?? false
  );
  const [fleetbaseHost, setFleetbaseHost] = useState(
    initialSettings?.fleetbaseHost ?? ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      await onSave({
        companyId: initialSettings?.companyId?.toString() || '1',
        branchId: initialSettings?.branchId?.toString() || null,
        warehouseId: initialSettings?.warehouseId?.toString() || null,
        allowPartialFulfillment,
        autoAllocateOnConfirmation,
        requireQualityInspection,
        requireMultiPackagePacking,
        requireDeliveryReview,
        podRequireRecipientName,
        podRequireSignature,
        podRequirePhoto,
        podRequireOtp,
        podAllowManualConfirmation,
        fleetbaseEnabled,
        fleetbaseAutoDispatch,
        fleetbaseHost: fleetbaseHost.trim() || null,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Allocation & Warehouse Operations */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            {t('components.settingsForm.allocationSectionTitle')}
          </CardTitle>
          <CardDescription>
            {t('components.settingsForm.allocationSectionDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">
                {t('components.settingsForm.allowPartialTitle')}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('components.settingsForm.allowPartialDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowPartialFulfillment}
              onChange={(e) => setAllowPartialFulfillment(e.target.checked)}
              className="h-4 w-4 rounded text-primary"
            />
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">
                {t('components.settingsForm.autoAllocateTitle')}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('components.settingsForm.autoAllocateDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoAllocateOnConfirmation}
              onChange={(e) => setAutoAllocateOnConfirmation(e.target.checked)}
              className="h-4 w-4 rounded text-primary"
            />
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">
                {t('components.settingsForm.requireQcTitle')}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('components.settingsForm.requireQcDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={requireQualityInspection}
              onChange={(e) => setRequireQualityInspection(e.target.checked)}
              className="h-4 w-4 rounded text-primary"
            />
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">
                {t('components.settingsForm.enforcePackingTitle')}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('components.settingsForm.enforcePackingDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={requireMultiPackagePacking}
              onChange={(e) => setRequireMultiPackagePacking(e.target.checked)}
              className="h-4 w-4 rounded text-primary"
            />
          </div>
        </CardContent>
      </Card>

      {/* Proof of Delivery & Governance */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-purple-600" />
            {t('components.settingsForm.podSectionTitle')}
          </CardTitle>
          <CardDescription>
            {t('components.settingsForm.podSectionDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">
                {t('components.settingsForm.enableReviewTitle')}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('components.settingsForm.enableReviewDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={requireDeliveryReview}
              onChange={(e) => setRequireDeliveryReview(e.target.checked)}
              className="h-4 w-4 rounded text-primary"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">
                {t('components.settingsForm.requireRecipientName')}
              </span>
              <input
                type="checkbox"
                checked={podRequireRecipientName}
                onChange={(e) => setPodRequireRecipientName(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">
                {t('components.settingsForm.requireSignature')}
              </span>
              <input
                type="checkbox"
                checked={podRequireSignature}
                onChange={(e) => setPodRequireSignature(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">
                {t('components.settingsForm.requirePhoto')}
              </span>
              <input
                type="checkbox"
                checked={podRequirePhoto}
                onChange={(e) => setPodRequirePhoto(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">
                {t('components.settingsForm.requireOtp')}
              </span>
              <input
                type="checkbox"
                checked={podRequireOtp}
                onChange={(e) => setPodRequireOtp(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Fleetbase Integration */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Truck className="w-5 h-5 text-blue-600" />
            {t('components.settingsForm.fleetbaseSectionTitle')}
          </CardTitle>
          <CardDescription>
            {t('components.settingsForm.fleetbaseSectionDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">
                {t('components.settingsForm.enableFleetbaseTitle')}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('components.settingsForm.enableFleetbaseDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={fleetbaseEnabled}
              onChange={(e) => setFleetbaseEnabled(e.target.checked)}
              className="h-4 w-4 rounded text-primary"
            />
          </div>

          {fleetbaseEnabled && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
                <div>
                  <div className="font-semibold text-sm">
                    {t('components.settingsForm.autoDispatchTitle')}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t('components.settingsForm.autoDispatchDesc')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={fleetbaseAutoDispatch}
                  onChange={(e) => setFleetbaseAutoDispatch(e.target.checked)}
                  className="h-4 w-4 rounded text-primary"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  {t('components.settingsForm.fleetbaseHostLabel')}
                </Label>
                <Input
                  value={fleetbaseHost}
                  onChange={(e) => setFleetbaseHost(e.target.value)}
                  placeholder={t('components.settingsForm.fleetbaseHostPlaceholder')}
                  className="h-9 text-xs"
                  dir="ltr"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={isSubmitting || isLoading} className="gap-2">
          <Save className="w-4 h-4" />
          {isSubmitting
            ? t('components.settingsForm.submitting')
            : t('components.settingsForm.saveBtn')}
        </Button>
      </div>
    </form>
  );
};

/**
 * Fulfillment Configuration Settings Form
 * Feature: 020-fulfillment-shipment-management
 * Task: T075
 * @module modules/fulfillment/components/settings/FulfillmentSettingsForm
 */

import React, { useState } from 'react';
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
            Allocation & Warehouse Rules
          </CardTitle>
          <CardDescription>
            Configure inventory reservation precedence and multi-package packing requirements
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">Allow Partial Fulfillment</div>
              <div className="text-xs text-muted-foreground">
                Permit warehouses to allocate and dispatch available lines when some items are out of stock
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
              <div className="font-semibold text-sm">Auto-Allocate Orders on Confirmation</div>
              <div className="text-xs text-muted-foreground">
                Automatically reserve warehouse stock as soon as sales orders are confirmed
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
              <div className="font-semibold text-sm">Require Quality Inspection (QC Gate)</div>
              <div className="text-xs text-muted-foreground">
                Require picked merchandise to pass quality control inspection before packing and shipping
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
              <div className="font-semibold text-sm">Enforce Multi-Package Packing Dimensions</div>
              <div className="text-xs text-muted-foreground">
                Require box weights, length, width, and height before printing shipping labels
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
            Proof of Delivery (POD) & Review Rules
          </CardTitle>
          <CardDescription>
            Select enabled verification methods collected by drivers and dispatch staff
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">Enable Delivery Review Workflow</div>
              <div className="text-xs text-muted-foreground">
                Delivered shipments enter Awaiting Review queue before final order completion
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
              <span className="text-xs font-medium">Require Recipient Full Name</span>
              <input
                type="checkbox"
                checked={podRequireRecipientName}
                onChange={(e) => setPodRequireRecipientName(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">Require Customer Signature</span>
              <input
                type="checkbox"
                checked={podRequireSignature}
                onChange={(e) => setPodRequireSignature(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">Require Delivery Photo</span>
              <input
                type="checkbox"
                checked={podRequirePhoto}
                onChange={(e) => setPodRequirePhoto(e.target.checked)}
                className="h-4 w-4 rounded text-primary"
              />
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg bg-card">
              <span className="text-xs font-medium">Require OTP Verification Code</span>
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
            Fleetbase Fleet Platform Integration
          </CardTitle>
          <CardDescription>
            Synchronize ready parcels with external delivery dispatch and driver telemetry
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/20">
            <div>
              <div className="font-semibold text-sm">Enable Fleetbase Platform Synchronization</div>
              <div className="text-xs text-muted-foreground">
                Sync outbound shipments when status reaches Ready for Dispatch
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
                  <div className="font-semibold text-sm">Auto-Dispatch on Synchronization</div>
                  <div className="text-xs text-muted-foreground">
                    Automatically trigger fleet driver search without manual dispatch button click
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
                <Label className="text-xs font-semibold">Fleetbase API Host</Label>
                <Input
                  value={fleetbaseHost}
                  onChange={(e) => setFleetbaseHost(e.target.value)}
                  placeholder="https://api.fleetbase.io or self-hosted endpoint"
                  className="h-9 text-xs"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={isSubmitting || isLoading} className="gap-2">
          <Save className="w-4 h-4" />
          {isSubmitting ? 'Saving Configuration...' : 'Save Fulfillment Settings'}
        </Button>
      </div>
    </form>
  );
};

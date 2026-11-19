/**
 * Fulfillment Configuration Settings Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T078
 * @module routes/fulfillment/settings
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getFulfillmentSettingsFn,
  updateFulfillmentSettingsFn,
} from '@/modules/fulfillment/api/fulfillment-settings.server';
import { FulfillmentSettingsForm } from '@/modules/fulfillment/components/settings/FulfillmentSettingsForm';
import { Settings } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/settings')({
  component: FulfillmentSettingsPage,
});

function FulfillmentSettingsPage() {
  const queryClient = useQueryClient();
  const companyId = '1';

  const { data: settings, isLoading } = useQuery({
    queryKey: ['fulfillment-settings', companyId],
    queryFn: () => getFulfillmentSettingsFn({ data: { companyId } }),
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) =>
      updateFulfillmentSettingsFn({
        data: { data },
      }),
    onSuccess: () => {
      toast.success('Fulfillment settings updated successfully');
      queryClient.invalidateQueries({ queryKey: ['fulfillment-settings'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update settings');
    },
  });

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div className="flex items-center gap-3 pb-4 border-b">
        <div className="p-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20">
          <Settings className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fulfillment Configuration</h1>
          <p className="text-sm text-muted-foreground">
            Configure company-wide policies for allocation, QC inspection, POD proofs, and Fleetbase dispatch
          </p>
        </div>
      </div>

      <FulfillmentSettingsForm
        initialSettings={settings}
        isLoading={isLoading}
        onSave={async (newSettings) => {
          await updateMutation.mutateAsync(newSettings);
        }}
      />
    </div>
  );
}

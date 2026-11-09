/**
 * Purchasing Settings Configuration Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/settings
 */

import React, { useState, useEffect } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Settings,
  Save,
  CheckCircle2,
  AlertCircle,
  FileText,
  ShieldAlert,
  Percent,
  RotateCcw,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import {
  getPurchasingSettingsServerFn,
  updatePurchasingSettingsServerFn,
} from '@/modules/purchasing/api/purchasing-settings.api';

export const Route = createFileRoute('/purchasing/settings')({
  component: PurchasingSettingsPage,
});

export function PurchasingSettingsPage() {
  const queryClient = useQueryClient();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form State
  const [poPrefix, setPoPrefix] = useState('PO');
  const [grnPrefix, setGrnPrefix] = useState('GRN');
  const [revPrefix, setRevPrefix] = useState('REV');
  const [overReceivingPolicy, setOverReceivingPolicy] = useState<
    'STRICT_PROHIBIT' | 'ALLOW_WITHIN_TOLERANCE'
  >('STRICT_PROHIBIT');
  const [tolerancePercent, setTolerancePercent] = useState('0.0000');
  const [allowPartial, setAllowPartial] = useState(true);
  const [requireApproval, setRequireApproval] = useState(false);
  const [defaultPaymentTerms, setDefaultPaymentTerms] = useState('Net 30 Days');

  const { data: settings, isLoading } = useQuery({
    queryKey: ['purchasing-settings'],
    queryFn: () => getPurchasingSettingsServerFn(),
  });

  useEffect(() => {
    if (settings) {
      setPoPrefix(settings.poNumberPrefix);
      setGrnPrefix(settings.receiptNumberPrefix);
      setRevPrefix(settings.reversalNumberPrefix);
      setOverReceivingPolicy(settings.overReceivingPolicy as any);
      setTolerancePercent(settings.overReceivingTolerancePercent);
      setAllowPartial(settings.allowPartialReceiving);
      setRequireApproval(settings.requireReceiptApproval);
      setDefaultPaymentTerms(settings.defaultPaymentTerms || 'Net 30 Days');
    }
  }, [settings]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      setSuccessMessage(null);
      setErrorMessage(null);
      return await updatePurchasingSettingsServerFn({
        data: {
          companyId: settings?.companyId || '',
          poNumberPrefix: poPrefix,
          receiptNumberPrefix: grnPrefix,
          reversalNumberPrefix: revPrefix,
          overReceivingPolicy,
          overReceivingTolerancePercent: tolerancePercent,
          allowPartialReceiving: allowPartial,
          requireReceiptApproval: requireApproval,
          defaultPaymentTerms,
        },
      });
    },
    onSuccess: () => {
      setSuccessMessage('Purchasing settings updated successfully.');
      queryClient.invalidateQueries({ queryKey: ['purchasing-settings'] });
    },
    onError: (err: unknown) => {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to update purchasing settings.'
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate();
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link to="/purchasing/dashboard">
          <Button variant="ghost" size="icon" className="h-9 w-9">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings className="h-6 w-6 text-primary" />
            Purchasing Module Configuration
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure document numbering prefixes, receiving dock tolerances, and approval policies
          </p>
        </div>
      </div>

      {successMessage && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-lg flex items-center gap-3 text-sm">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg flex items-center gap-3 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Document Numbering Card */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Document Numbering Prefixes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Purchase Order Prefix
                </label>
                <Input
                  value={poPrefix}
                  onChange={(e) => setPoPrefix(e.target.value.toUpperCase())}
                  className="font-mono text-sm"
                  maxLength={10}
                  required
                />
                <span className="text-[11px] text-muted-foreground mt-1 block">e.g. PO-2026-0001</span>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Goods Receipt Prefix (GRN)
                </label>
                <Input
                  value={grnPrefix}
                  onChange={(e) => setGrnPrefix(e.target.value.toUpperCase())}
                  className="font-mono text-sm"
                  maxLength={10}
                  required
                />
                <span className="text-[11px] text-muted-foreground mt-1 block">e.g. GRN-2026-0001</span>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Reversal Note Prefix
                </label>
                <Input
                  value={revPrefix}
                  onChange={(e) => setRevPrefix(e.target.value.toUpperCase())}
                  className="font-mono text-sm"
                  maxLength={10}
                  required
                />
                <span className="text-[11px] text-muted-foreground mt-1 block">e.g. REV-2026-0001</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Warehouse Dock Receiving Policies */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" />
              Dock Receiving Policies & Over-Receiving Tolerances
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                Over-Receiving Policy
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    overReceivingPolicy === 'STRICT_PROHIBIT'
                      ? 'border-primary bg-primary/5'
                      : 'border-border'
                  }`}
                  onClick={() => setOverReceivingPolicy('STRICT_PROHIBIT')}
                >
                  <div className="font-semibold text-sm text-foreground">Strict Prohibit</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Warehouse receivers cannot accept a quantity exceeding remaining PO line balance.
                  </p>
                </div>

                <div
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    overReceivingPolicy === 'ALLOW_WITHIN_TOLERANCE'
                      ? 'border-primary bg-primary/5'
                      : 'border-border'
                  }`}
                  onClick={() => setOverReceivingPolicy('ALLOW_WITHIN_TOLERANCE')}
                >
                  <div className="font-semibold text-sm text-foreground">
                    Allow Within Tolerance
                  </div >
                  <p className="text-xs text-muted-foreground mt-1">
                    Allow deliveries up to configured percentage above remaining PO line balance.
                  </p>
                </div>
              </div>
            </div>

            {overReceivingPolicy === 'ALLOW_WITHIN_TOLERANCE' && (
              <div className="pt-2">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Allowed Over-Receiving Tolerance (%)
                </label>
                <div className="flex items-center gap-2 max-w-xs">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={tolerancePercent}
                    onChange={(e) => setTolerancePercent(e.target.value)}
                    className="font-mono text-sm"
                  />
                  <Percent className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
            )}

            <div className="pt-2 border-t space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPartial}
                  onChange={(e) => setAllowPartial(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-sm font-medium text-foreground">
                  Allow Partial Receipts against a Purchase Order
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-sm font-medium text-foreground">
                  Require Quality Inspection Approval before Receipts can be Posted
                </span>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Commercial Defaults */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Commercial Defaults
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Default Payment Terms
              </label>
              <Input
                placeholder="e.g. Net 30 Days, Immediate Upon Delivery, Letter of Credit"
                value={defaultPaymentTerms}
                onChange={(e) => setDefaultPaymentTerms(e.target.value)}
                className="text-sm"
              />
            </div>
          </CardContent>
          <CardFooter className="flex justify-end pt-2">
            <Button type="submit" disabled={updateMutation.isPending} className="gap-2">
              <Save className="h-4 w-4" />
              {updateMutation.isPending ? 'Saving...' : 'Save Configuration'}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}


/**
 * Rule Builder Form Dialog Component
 * Allows configuring cycle count schedules and event-driven automation rules.
 * Feature: 019-stock-count-management (T062)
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
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import type { CreateAutomationRuleInput } from '../../schemas/count-automation.schema';
import { Zap, Loader2 } from 'lucide-react';

interface RuleBuilderFormProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  plans: Array<{ id: string; name: string; planNumber: string }>;
  warehouses: Array<{ id: string; name: string }>;
  onSubmit: (data: CreateAutomationRuleInput) => Promise<void>;
  isLoading?: boolean;
}

export function RuleBuilderForm({
  isOpen,
  onClose,
  companyId,
  plans,
  warehouses,
  onSubmit,
  isLoading = false,
}: RuleBuilderFormProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerType, setTriggerType] = useState<any>('SCHEDULED_RECURRING');
  const [planId, setPlanId] = useState(plans[0]?.id || '');
  const [targetWarehouseId, setTargetWarehouseId] = useState(warehouses[0]?.id || '');
  const [cronSchedule, setCronSchedule] = useState('0 2 * * 1');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !planId || !targetWarehouseId) return;

    await onSubmit({
      companyId,
      name,
      description: description || undefined,
      triggerType,
      planId,
      targetWarehouseId,
      cronSchedule: cronSchedule || undefined,
      conditions: {},
      isActive: true,
    });
    setName('');
    setDescription('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            Create Cycle Count Automation Rule
          </DialogTitle>
          <DialogDescription>
            Configure automatic session generation based on scheduled intervals or real-time event triggers.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="rule-name">Rule Name *</Label>
            <Input
              id="rule-name"
              placeholder="e.g. Weekly Class A Electronics Count"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Trigger Type</Label>
              <Select value={triggerType} onValueChange={setTriggerType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Trigger" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SCHEDULED_RECURRING">Scheduled Cron</SelectItem>
                  <SelectItem value="ABC_CLASSIFICATION">ABC Classification</SelectItem>
                  <SelectItem value="HIGH_VALUE_MOVEMENT_TRIGGER">High Value Movement</SelectItem>
                  <SelectItem value="REPEATED_ADJUSTMENT_TRIGGER">Repeat Adjustments</SelectItem>
                  <SelectItem value="SAFETY_STOCK_VIOLATION_TRIGGER">Safety Stock Breach</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Target Warehouse</Label>
              <Select value={targetWarehouseId} onValueChange={setTargetWarehouseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Warehouse" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Count Plan Template</Label>
            <Select value={planId} onValueChange={setPlanId}>
              <SelectTrigger>
                <SelectValue placeholder="Select Base Plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({p.planNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {(triggerType === 'SCHEDULED_RECURRING' || triggerType === 'ABC_CLASSIFICATION') && (
            <div className="space-y-1.5">
              <Label htmlFor="cron-schedule">Cron Expression / Schedule</Label>
              <Input
                id="cron-schedule"
                placeholder="0 2 * * 1 (Weekly Mondays 2 AM)"
                value={cronSchedule}
                onChange={(e) => setCronSchedule(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="description">Description (Optional)</Label>
            <Textarea
              id="description"
              placeholder="Notes regarding execution purpose or escalation path..."
              rows={2}
              className="resize-none"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !name.trim()}>
              {isLoading && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Create Automation Rule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

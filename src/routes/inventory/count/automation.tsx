/**
 * Stock Count Automation Management Route View
 * Feature: 019-stock-count-management (T063)
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listAutomationRulesServerFn,
  createAutomationRuleServerFn,
  executeRuleServerFn,
  deleteAutomationRuleServerFn,
} from '@/modules/stock-count/api/count-automation.server';
import { listCountPlansServerFn } from '@/modules/stock-count/api/count-plans.server';
import {
  AutomationRulesTable,
  type AutomationRuleItem,
} from '@/modules/stock-count/components/automation/AutomationRulesTable';
import { RuleBuilderForm } from '@/modules/stock-count/components/automation/RuleBuilderForm';
import { Button } from '@/components/ui/button';
import { Plus, RotateCw, Zap } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export const Route = createFileRoute('/inventory/count/automation')({
  component: AutomationManagementRoute,
});

function AutomationManagementRoute() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const companyId = '1';

  // Fetch Rules
  const {
    data: rulesResponse,
    isLoading: isRulesLoading,
    refetch,
  } = useQuery({
    queryKey: ['stock-count', 'automation-rules', companyId],
    queryFn: () => listAutomationRulesServerFn({ data: { companyId } }),
  });

  // Fetch Plans for Builder
  const { data: plansResponse } = useQuery({
    queryKey: ['stock-count', 'plans', companyId],
    queryFn: () => listCountPlansServerFn({ data: { companyId } }),
  });

  // Create Mutation
  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await createAutomationRuleServerFn({ data: { data, actorEmployeeId: '1' } });
      if (!res.success) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      toast({ title: 'Success', description: 'Automation rule created successfully.' });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'automation-rules'] });
      setIsCreateOpen(false);
    },
    onError: (err: any) => {
      toast({ title: 'Creation Failed', description: err.message, variant: 'destructive' });
    },
  });

  // Execute Mutation
  const executeMutation = useMutation({
    mutationFn: async (ruleId: string) => {
      const res = await executeRuleServerFn({ data: { ruleId, forceRun: false } });
      if (!res.success) throw new Error(res.error || (res as any).data?.reason);
      return res.data;
    },
    onSuccess: (data: any) => {
      toast({
        title: 'Rule Executed',
        description: `Session ${data.sessionNumber} generated successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'automation-rules'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Execution Skipped / Failed',
        description: err.message,
        variant: 'destructive',
      });
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async (ruleId: string) => {
      const res = await deleteAutomationRuleServerFn({ data: { ruleId } });
      if (!res.success) throw new Error(res.error);
    },
    onSuccess: () => {
      toast({ title: 'Success', description: 'Rule deleted.' });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'automation-rules'] });
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  const rules = rulesResponse?.success ? rulesResponse.data : [];
  const plans = (plansResponse && 'items' in plansResponse ? (plansResponse as any).items : plansResponse) ?? [];

  // Temporary mock warehouses if not fetched directly
  const warehouses = [
    { id: '1', name: 'Main Distribution Center' },
    { id: '2', name: 'Retail Store A' },
  ];

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Zap className="w-6 h-6 text-primary" />
            Cycle Count Automation Engine
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure scheduled ABC cycle counts and autonomous event triggers to generate count sessions automatically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RotateCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setIsCreateOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            New Rule
          </Button>
        </div>
      </div>

      <AutomationRulesTable
        rules={rules as any}
        onExecute={(id) => executeMutation.mutate(id)}
        onDelete={(id) => deleteMutation.mutate(id)}
        isExecuting={executeMutation.isPending}
      />

      {isCreateOpen && (
        <RuleBuilderForm
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          companyId={companyId}
          plans={plans.map((p: any) => ({ id: p.id, name: p.name, planNumber: p.planNumber }))}
          warehouses={warehouses}
          onSubmit={async (data) => {
            await createMutation.mutateAsync(data);
          }}
          isLoading={createMutation.isPending}
        />
      )}
    </div>
  );
}

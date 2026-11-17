/**
 * Stock Count Approvals Route View
 * Feature: 019-stock-count-management (T057)
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getApprovalQueueServerFn,
  approveSessionServerFn,
  rejectSessionServerFn,
  postAdjustmentsServerFn,
} from '@/modules/stock-count/api/count-approvals.server';
import {
  CountApprovalQueue,
  type ApprovalQueueItem,
} from '@/modules/stock-count/components/approvals/CountApprovalQueue';
import { ApprovalConfirmDialog } from '@/modules/stock-count/components/approvals/ApprovalConfirmDialog';
import { Button } from '@/components/ui/button';
import { RotateCw, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export const Route = createFileRoute('/inventory/count/approvals')({
  component: CountApprovalsRoute,
});

function CountApprovalsRoute() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedSession, setSelectedSession] = useState<ApprovalQueueItem | null>(null);

  // Hardcoded or context-based company ID
  const companyId = '1';

  const {
    data: queueResponse,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['stock-count', 'approval-queue', companyId],
    queryFn: () => getApprovalQueueServerFn({ data: { companyId } }),
  });

  // Approve & Post Mutation
  const approveAndPostMutation = useMutation({
    mutationFn: async ({ sessionId, notes }: { sessionId: string; notes: string }) => {
      // Step 1: Approve session
      const approveRes = (await approveSessionServerFn({
        data: {
          input: { sessionId, notes, approvalTier: 1 },
          approverEmployeeId: '1', // Fallback manager
        },
      })) as { success: boolean; data?: any; error?: string };
      if (!approveRes.success) throw new Error(approveRes.error);

      // Step 2: Post adjustments
      const idempotencyKey = `CNT-ADJ-${sessionId}-${Date.now()}`;
      const postRes = (await postAdjustmentsServerFn({
        data: {
          input: { sessionId, idempotencyKey, notes },
          actorEmployeeId: '1',
        },
      })) as { success: boolean; data?: any; error?: string };
      if (!postRes.success) throw new Error(postRes.error);

      return postRes.data;
    },
    onSuccess: () => {
      toast({
        title: 'Session Approved & Posted',
        description: 'Inventory adjustments successfully posted to ledger and operational locks released.',
      });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'approval-queue'] });
      setSelectedSession(null);
    },
    onError: (err: any) => {
      toast({
        title: 'Approval Failed',
        description: err.message,
        variant: 'destructive',
      });
    },
  });

  // Reject Mutation
  const rejectMutation = useMutation({
    mutationFn: async ({ sessionId, reason }: { sessionId: string; reason: string }) => {
      const res = await rejectSessionServerFn({
        data: {
          input: { sessionId, reason },
          approverEmployeeId: '1',
        },
      });
      if (!res.success) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      toast({
        title: 'Session Rejected',
        description: 'Session returned to recounting for physical verification.',
      });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'approval-queue'] });
      setSelectedSession(null);
    },
    onError: (err: any) => {
      toast({
        title: 'Rejection Failed',
        description: err.message,
        variant: 'destructive',
      });
    },
  });

  const items = queueResponse?.success ? queueResponse.data : [];

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-primary" />
            Stock Count Authorizations
          </h1>
          <p className="text-sm text-muted-foreground">
            Review completed physical counts, inspect discrepancy financial impact, and authorize ledger adjustments.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RotateCw className="w-4 h-4 mr-1.5" />
          Refresh Queue
        </Button>
      </div>

      <CountApprovalQueue
        items={items as any}
        onReview={(item) => setSelectedSession(item)}
        isLoading={isLoading}
      />

      <ApprovalConfirmDialog
        isOpen={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        session={selectedSession}
        onApproveAndPost={async (sessionId, notes) => {
          await approveAndPostMutation.mutateAsync({ sessionId, notes });
        }}
        onReject={async (sessionId, reason) => {
          await rejectMutation.mutateAsync({ sessionId, reason });
        }}
        isLoading={approveAndPostMutation.isPending || rejectMutation.isPending}
      />
    </div>
  );
}

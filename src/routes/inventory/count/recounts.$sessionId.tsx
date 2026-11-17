/**
 * Recounts & Discrepancies Management Route View
 * Feature: 019-stock-count-management (T050)
 */

import React, { useState } from 'react';
import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getRecountsForSessionServerFn,
  getMultiRoundComparisonServerFn,
  resolveRecountServerFn,
  logVarianceInvestigationServerFn,
} from '@/modules/stock-count/api/count-recounts.server';
import { RecountComparisonTable } from '@/modules/stock-count/components/recounts/RecountComparisonTable';
import { VarianceInvestigationModal } from '@/modules/stock-count/components/variances/VarianceInvestigationModal';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, RotateCw, History, Search, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export const Route = createFileRoute('/inventory/count/recounts/$sessionId')({
  component: RecountsManagementRoute,
});

function RecountsManagementRoute() {
  const params = useParams({ strict: false }) as { sessionId?: string };
  const sessionId = params.sessionId;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedVarianceId, setSelectedVarianceId] = useState<string | null>(null);
  const [investigatingVariance, setInvestigatingVariance] = useState<{
    id: string;
    itemCode: string;
    productName: string;
    notes?: string | null;
    status?: string;
  } | null>(null);

  // Fetch session recounts
  const {
    data: recountsResponse,
    isLoading: isRecountsLoading,
    refetch: refetchRecounts,
  } = useQuery({
    queryKey: ['stock-count', 'recounts', sessionId],
    queryFn: () => getRecountsForSessionServerFn({ data: { sessionId: sessionId! } }),
    enabled: Boolean(sessionId),
  });

  // Fetch selected comparison
  const {
    data: comparisonResponse,
    isLoading: isComparisonLoading,
    refetch: refetchComparison,
  } = useQuery({
    queryKey: ['stock-count', 'comparison', selectedVarianceId],
    queryFn: () => getMultiRoundComparisonServerFn({ data: { sessionId: selectedVarianceId! } }),
    enabled: Boolean(selectedVarianceId),
  });

  // Resolve Recount Mutation
  const resolveMutation = useMutation({
    mutationFn: async ({ recountId, roundNumber }: { recountId: string; roundNumber: number }) => {
      const res = (await resolveRecountServerFn({
        data: {
          input: {
            recountId,
            resolutionReason: `Round ${roundNumber} accepted by supervisor`,
            selectedRound: roundNumber,
          },
          resolverEmployeeId: '1', // Supervisor fallback
        },
      })) as { success: boolean; data?: any; error?: string };
      if (!res.success) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      toast({ title: 'Success', description: 'Recount resolved successfully' });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'recounts', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'comparison', selectedVarianceId] });
      refetchComparison();
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  // Investigation Mutation
  const investigationMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = (await logVarianceInvestigationServerFn({
        data: {
          input: data,
          actorEmployeeId: '1',
        },
      })) as { success: boolean; data?: any; error?: string };
      if (!res.success) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      toast({ title: 'Success', description: 'Investigation findings recorded' });
      queryClient.invalidateQueries({ queryKey: ['stock-count', 'recounts', sessionId] });
      setInvestigatingVariance(null);
    },
    onError: (err: any) => {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    },
  });

  const recounts = ((recountsResponse as any)?.success ? (recountsResponse as any).data : null) ?? [];
  const comparison = (comparisonResponse as any)?.success ? (comparisonResponse as any).data : null;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link to={`/inventory/count/variances/${sessionId}` as any}>
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Recounts & Investigations</h1>
            <p className="text-sm text-muted-foreground">
              Review multi-round recount assignments, audit variance discrepancies, and record findings.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetchRecounts()}>
            <RotateCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Recount List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="w-4 h-4 text-primary" />
            Active Recounts ({recounts.length})
          </CardTitle>
          <CardDescription>
            All flagged lines assigned to independent counters for secondary verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isRecountsLoading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : recounts.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              No recounts requested for this session.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item Code</TableHead>
                  <TableHead>Product / Variant</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Round</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recounts.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">{r.itemCode}</TableCell>
                    <TableCell className="font-medium">
                      {r.productName}
                      <span className="text-xs text-muted-foreground block">{r.variantName}</span>
                    </TableCell>
                    <TableCell>{r.locationName || 'Warehouse'}</TableCell>
                    <TableCell>
                      <Badge variant="outline">Round {r.roundNumber}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{r.assigneeName}</TableCell>
                    <TableCell className="text-xs max-w-xs truncate">{r.recountReason}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.status === 'RESOLVED'
                            ? 'default'
                            : r.status === 'COMPLETED'
                            ? 'secondary'
                            : 'outline'
                        }
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedVarianceId(r.varianceId)}
                        >
                          <History className="w-3.5 h-3.5 mr-1" />
                          Compare
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setInvestigatingVariance({
                              id: r.varianceId,
                              itemCode: r.itemCode,
                              productName: r.productName,
                            })
                          }
                        >
                          <Search className="w-3.5 h-3.5 mr-1" />
                          Investigate
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Selected Multi-Round Comparison */}
      {selectedVarianceId && (
        <div className="mt-6">
          {isComparisonLoading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : comparison ? (
            <RecountComparisonTable
              data={comparison as any}
              onAcceptRound={(round) => {
                const recount = (comparison.recounts as any[])?.find((r: any) => r.roundNumber === round) || (comparison.recounts as any[])?.[0];
                if (recount) {
                  resolveMutation.mutate({
                    recountId: recount.id,
                    roundNumber: round,
                  });
                }
              }}
              isResolving={resolveMutation.isPending}
            />
          ) : null}
        </div>
      )}

      {/* Investigation Modal */}
      {investigatingVariance && (
        <VarianceInvestigationModal
          isOpen={Boolean(investigatingVariance)}
          onClose={() => setInvestigatingVariance(null)}
          varianceId={investigatingVariance.id}
          itemCode={investigatingVariance.itemCode}
          productName={investigatingVariance.productName}
          onSubmit={async (values) => {
            await investigationMutation.mutateAsync(values);
          }}
          isLoading={investigationMutation.isPending}
        />
      )}
    </div>
  );
}

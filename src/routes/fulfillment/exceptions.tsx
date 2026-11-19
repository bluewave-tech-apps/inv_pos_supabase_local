/**
 * Fulfillment Exceptions Queue Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T060
 * @module routes/fulfillment/exceptions
 */

import React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listFulfillmentExceptionsFn,
  resolveFulfillmentExceptionFn,
} from '@/modules/fulfillment/api/fulfillment-exceptions.server';
import {
  FulfillmentExceptionsTable,
  FulfillmentExceptionRow,
} from '@/modules/fulfillment/components/exceptions/FulfillmentExceptionsTable';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/exceptions')({
  component: FulfillmentExceptionsPage,
});

function FulfillmentExceptionsPage() {
  const queryClient = useQueryClient();
  const companyId = '1';

  const { data: exceptionsData, isLoading } = useQuery({
    queryKey: ['fulfillment-exceptions', companyId],
    queryFn: () => listFulfillmentExceptionsFn({ data: { companyId } }),
  });

  const resolveMutation = useMutation({
    mutationFn: (params: { exceptionId: string; resolutionNotes: string }) =>
      resolveFulfillmentExceptionFn({
        data: {
          data: {
            companyId,
            exceptionId: params.exceptionId,
            resolutionNotes: params.resolutionNotes,
          },
          resolverEmployeeId: '1',
        },
      }),
    onSuccess: () => {
      toast.success('Fulfillment exception resolved successfully');
      queryClient.invalidateQueries({ queryKey: ['fulfillment-exceptions'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to resolve exception');
    },
  });

  const rows: FulfillmentExceptionRow[] = (exceptionsData?.items || []).map((e: any) => ({
    id: e.id.toString(),
    fulfillmentId: e.fulfillmentId.toString(),
    fulfillmentNumber: e.fulfillment?.fulfillmentNumber || 'N/A',
    exceptionType: e.exceptionType,
    severity: e.severity,
    status: e.status,
    description: e.description,
    resolutionNotes: e.resolutionNotes,
    reporterEmployeeName: e.reportedByEmployee
      ? `${e.reportedByEmployee.firstName || ''} ${e.reportedByEmployee.lastName || ''}`.trim()
      : null,
    resolverEmployeeName: e.resolvedByEmployee
      ? `${e.resolvedByEmployee.firstName || ''} ${e.resolvedByEmployee.lastName || ''}`.trim()
      : null,
    createdAt: new Date(e.createdAt).toLocaleDateString(),
  }));

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-red-50 text-destructive border border-red-200">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fulfillment Exceptions Queue</h1>
          <p className="text-sm text-muted-foreground">
            Investigate damaged stock, picking shortages, and failed delivery attempts
          </p>
        </div>
      </div>

      <FulfillmentExceptionsTable
        exceptions={rows}
        isLoading={isLoading}
        onResolveException={async (exceptionId, resolutionNotes) => {
          await resolveMutation.mutateAsync({ exceptionId, resolutionNotes });
        }}
      />
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import {
  CheckCircle2,
  XCircle,
  KeyRound,
  ShieldAlert,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  decidePosApprovalServerFn,
  grantInlinePinOverrideServerFn,
  listPosApprovalsServerFn,
} from '../api/pos-returns.api';
import type {
  PosActionApprovalDto,
  PosApprovalOperationType,
  PosApprovalStatus,
} from '../types/pos.types';

export interface PosApprovalsQueuePanelProps {
  terminalId?: string;
  showInlinePinGrant?: boolean;
  onApprovalGranted?: (approval: PosActionApprovalDto) => void;
}

const OP_TYPES: PosApprovalOperationType[] = [
  'MANUAL_DISCOUNT',
  'PRICE_OVERRIDE',
  'STOCK_OVERRIDE',
  'REFUND_OVERRIDE',
  'PAYMENT_VOID',
  'REGISTER_VARIANCE',
  'FORCE_CLOSE_SESSION',
  'FORCE_CLOSE_REGISTER',
  'OFFLINE_CONFLICT',
];

export function PosApprovalsQueuePanel({
  terminalId,
  showInlinePinGrant = true,
  onApprovalGranted,
}: PosApprovalsQueuePanelProps) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'ALL' | PosApprovalStatus>('PENDING');
  const [searchFilter, setSearchFilter] = useState('');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [approverPinInput, setApproverPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Inline PIN override form state
  const [inlineOp, setInlineOp] = useState<PosApprovalOperationType>('REFUND_OVERRIDE');
  const [inlineRefId, setInlineRefId] = useState('');
  const [inlineAmount, setInlineAmount] = useState('');
  const [inlineReason, setInlineReason] = useState('');
  const [supervisorEmpId, setSupervisorEmpId] = useState('');
  const [supervisorPin, setSupervisorPin] = useState('');

  const {
    data: approvals = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['pos-approvals-queue', terminalId, statusFilter],
    queryFn: () =>
      listPosApprovalsServerFn({
        data: {
          terminalId: terminalId || undefined,
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          limit: 100,
        },
      }),
  });

  const decideMutation = useMutation({
    mutationFn: (vars: { approvalId: string; decision: 'APPROVED' | 'REJECTED' }) =>
      decidePosApprovalServerFn({
        data: {
          approvalId: vars.approvalId,
          decision: vars.decision,
          decisionNotes: decisionNotes[vars.approvalId] || undefined,
          approverPin: approverPinInput.trim() ? approverPinInput.trim() : undefined,
        },
      }),
    onSuccess: (updated) => {
      setErrorMsg(null);
      setSuccessMsg(`Approval ${updated.operationType} marked ${updated.status}.`);
      queryClient.invalidateQueries({ queryKey: ['pos-approvals-queue'] });
      if (updated.status === 'APPROVED') onApprovalGranted?.(updated);
    },
    onError: (err) => {
      setSuccessMsg(null);
      setErrorMsg(err instanceof Error ? err.message : 'Approval decision failed.');
    },
  });

  const pinGrantMutation = useMutation({
    mutationFn: () => {
      if (!terminalId) {
        throw new Error('Select a POS terminal before issuing an inline PIN override.');
      }
      return grantInlinePinOverrideServerFn({
        data: {
          terminalId,
          operationType: inlineOp,
          referenceEntityType: 'POS_ACTION',
          referenceEntityId: inlineRefId.trim() || terminalId,
          requestedAmount: inlineAmount.trim() || undefined,
          reason: inlineReason.trim(),
          approverEmployeeId: supervisorEmpId.trim(),
          approverPin: supervisorPin.trim(),
        },
      });
    },
    onSuccess: (granted) => {
      setErrorMsg(null);
      setSuccessMsg(`Inline supervisor PIN override approved (${granted.id}).`);
      setSupervisorPin('');
      setInlineReason('');
      queryClient.invalidateQueries({ queryKey: ['pos-approvals-queue'] });
      onApprovalGranted?.(granted);
    },
    onError: (err) => {
      setSuccessMsg(null);
      setErrorMsg(err instanceof Error ? err.message : 'Supervisor PIN override rejected.');
    },
  });

  const columns = useMemo<ColumnDef<PosActionApprovalDto>[]>(
    () => [
      {
        accessorKey: 'operationType',
        header: 'Operation',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <Badge variant="outline">{row.original.operationType}</Badge>
            <p className="text-[11px] text-muted-foreground font-mono">
              {row.original.referenceEntityType}: {row.original.referenceEntityId}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'requestedByName',
        header: 'Requester',
        cell: ({ row }) => (
          <div className="text-xs">
            <p className="font-medium">
              {row.original.requestedByName || `Employee #${row.original.requestedByEmployeeId}`}
            </p>
            <p className="text-muted-foreground">{row.original.reason}</p>
          </div>
        ),
      },
      {
        id: 'threshold',
        header: 'Amount / %',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.requestedAmount !== null && row.original.requestedAmount !== undefined
              ? `$${row.original.requestedAmount.toFixed(2)}`
              : row.original.requestedPercent !== null && row.original.requestedPercent !== undefined
                ? `${row.original.requestedPercent.toFixed(2)}%`
                : '—'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const st = row.original.status;
          const variant =
            st === 'APPROVED'
              ? 'default'
              : st === 'PENDING'
                ? 'secondary'
                : 'destructive';
          return (
            <div className="space-y-0.5">
              <Badge variant={variant}>{st}</Badge>
              {row.original.approverName && (
                <p className="text-[11px] text-muted-foreground">
                  by {row.original.approverName}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Decision',
        cell: ({ row }) =>
          row.original.status === 'PENDING' ? (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Notes..."
                className="h-8 w-36 text-xs"
                value={decisionNotes[row.original.id] ?? ''}
                onChange={(e) =>
                  setDecisionNotes((prev) => ({
                    ...prev,
                    [row.original.id]: e.target.value,
                  }))
                }
              />
              <Button
                size="sm"
                className="h-8"
                disabled={decideMutation.isPending}
                onClick={() =>
                  decideMutation.mutate({
                    approvalId: row.original.id,
                    decision: 'APPROVED',
                  })
                }
              >
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="h-8"
                disabled={decideMutation.isPending}
                onClick={() =>
                  decideMutation.mutate({
                    approvalId: row.original.id,
                    decision: 'REJECTED',
                  })
                }
              >
                <XCircle className="mr-1 h-3.5 w-3.5" />
                Reject
              </Button>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              {row.original.decisionNotes || 'Decided'}
            </span>
          ),
      },
    ],
    [decisionNotes, decideMutation]
  );

  const table = useReactTable({
    data: approvals,
    columns,
    state: { globalFilter: searchFilter },
    onGlobalFilterChange: setSearchFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {showInlinePinGrant && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" />
              Inline Supervisor PIN Override
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-6">
            <div>
              <Label className="text-xs">Operation</Label>
              <Select
                value={inlineOp}
                onValueChange={(v) => setInlineOp(v as PosApprovalOperationType)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OP_TYPES.map((op) => (
                    <SelectItem key={op} value={op}>
                      {op}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Reference ID</Label>
              <Input
                className="h-9 text-xs"
                placeholder="Invoice / Cart ID"
                value={inlineRefId}
                onChange={(e) => setInlineRefId(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Amount ($)</Label>
              <Input
                className="h-9 text-xs"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={inlineAmount}
                onChange={(e) => setInlineAmount(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Supervisor Employee ID</Label>
              <Input
                className="h-9 text-xs"
                placeholder="e.g. 2"
                value={supervisorEmpId}
                onChange={(e) => setSupervisorEmpId(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs">Supervisor PIN</Label>
              <Input
                className="h-9 text-xs"
                type="password"
                inputMode="numeric"
                placeholder="4-12 digits"
                value={supervisorPin}
                onChange={(e) => setSupervisorPin(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button
                className="h-9 w-full"
                disabled={
                  pinGrantMutation.isPending ||
                  !terminalId ||
                  !supervisorEmpId.trim() ||
                  !supervisorPin.trim() ||
                  inlineReason.trim().length < 3
                }
                onClick={() => pinGrantMutation.mutate()}
              >
                Verify & Approve
              </Button>
            </div>
            <div className="md:col-span-6">
              <Input
                className="h-9 text-xs"
                placeholder="Override justification reason (required, min 3 characters)..."
                value={inlineReason}
                onChange={(e) => setInlineReason(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-primary" />
            POS Approval Queue ({approvals.length})
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Filter approvals..."
              className="h-8 w-44 text-xs"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
            />
            <Input
              type="password"
              inputMode="numeric"
              placeholder="Optional PIN for decision"
              className="h-8 w-40 text-xs"
              value={approverPinInput}
              onChange={(e) => setApproverPinInput(e.target.value)}
            />
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'ALL' | PosApprovalStatus)}
            >
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PENDING">PENDING</SelectItem>
                <SelectItem value="APPROVED">APPROVED</SelectItem>
                <SelectItem value="REJECTED">REJECTED</SelectItem>
                <SelectItem value="EXPIRED">EXPIRED</SelectItem>
                <SelectItem value="ALL">All Statuses</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-8" onClick={() => refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">
                      Loading approval queue...
                    </TableCell>
                  </TableRow>
                ) : table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">
                      No POS approval requests found for filter {statusFilter}.
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id}>
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


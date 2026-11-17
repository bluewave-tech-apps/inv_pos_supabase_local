/**
 * Automation Rules Table Component
 * Lists scheduled cycle counting and event-driven automation rules.
 * Feature: 019-stock-count-management (T062)
 */

import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Play, Trash2, Calendar, Zap, Clock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

export interface AutomationRuleItem {
  id: string;
  name: string;
  description?: string | null;
  triggerType: string;
  planId: string;
  planName: string;
  planNumber: string;
  countType: string;
  warehouseName: string;
  warehouseCode: string;
  cronSchedule?: string | null;
  conditions?: Record<string, any>;
  isActive: boolean;
  lastRunAt?: Date | string | null;
  lastRunStatus?: string | null;
  totalLogsCount: number;
}

interface AutomationRulesTableProps {
  rules: AutomationRuleItem[];
  onExecute: (ruleId: string) => void;
  onDelete: (ruleId: string) => void;
  isExecuting?: boolean;
}

export function AutomationRulesTable({
  rules,
  onExecute,
  onDelete,
  isExecuting = false,
}: AutomationRulesTableProps) {
  if (rules.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center p-12 text-center">
          <Clock className="w-12 h-12 text-muted-foreground/50 mb-3" />
          <h3 className="font-semibold text-lg">No Automation Rules Configured</h3>
          <p className="text-sm text-muted-foreground max-w-sm mt-1">
            Create recurring cycle count schedules or event triggers to generate count sessions automatically.
          </p>
        </CardContent>
      </Card>
    );
  }

  const getTriggerBadge = (type: string) => {
    switch (type) {
      case 'ABC_CLASSIFICATION':
        return <Badge className="bg-purple-600 text-white">ABC Cycle</Badge>;
      case 'SCHEDULED_RECURRING':
        return <Badge className="bg-blue-600 text-white">Scheduled</Badge>;
      case 'HIGH_VALUE_MOVEMENT_TRIGGER':
        return <Badge className="bg-amber-600 text-white">High Value Event</Badge>;
      case 'REPEATED_ADJUSTMENT_TRIGGER':
        return <Badge className="bg-rose-600 text-white">Repeat Adj Event</Badge>;
      default:
        return <Badge variant="outline">{type}</Badge>;
    }
  };

  const getStatusBadge = (status?: string | null) => {
    if (!status) return <span className="text-xs text-muted-foreground">Never Run</span>;
    switch (status) {
      case 'SUCCESS':
        return <Badge className="bg-emerald-600 text-white">Success</Badge>;
      case 'SKIPPED':
        return <Badge variant="secondary">Skipped</Badge>;
      case 'FAILED':
        return <Badge variant="destructive">Failed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Zap className="w-5 h-5 text-primary" />
          Active Automation Rules ({rules.length})
        </CardTitle>
        <CardDescription>
          Automated cycle count generation jobs running on cron schedules or reacting to inventory events.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rule Name</TableHead>
              <TableHead>Trigger Type</TableHead>
              <TableHead>Target Warehouse</TableHead>
              <TableHead>Base Plan</TableHead>
              <TableHead>Cron Schedule</TableHead>
              <TableHead>Last Run</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.map((rule) => (
              <TableRow key={rule.id}>
                <TableCell>
                  <span className="font-medium text-sm block">{rule.name}</span>
                  {rule.description && (
                    <span className="text-xs text-muted-foreground block truncate max-w-xs">
                      {rule.description}
                    </span>
                  )}
                </TableCell>
                <TableCell>{getTriggerBadge(rule.triggerType)}</TableCell>
                <TableCell>
                  {rule.warehouseName}
                  <span className="text-xs text-muted-foreground block font-mono">
                    {rule.warehouseCode}
                  </span>
                </TableCell>
                <TableCell>
                  <span className="font-mono text-xs block">{rule.planNumber}</span>
                  <span className="text-xs text-muted-foreground">{rule.planName}</span>
                </TableCell>
                <TableCell>
                  <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                    {rule.cronSchedule || 'Event-Driven'}
                  </code>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    <div>{getStatusBadge(rule.lastRunStatus)}</div>
                    {rule.lastRunAt && (
                      <span className="text-xs text-muted-foreground block">
                        {new Date(rule.lastRunAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isExecuting}
                      onClick={() => onExecute(rule.id)}
                    >
                      <Play className="w-3.5 h-3.5 mr-1" />
                      Run Now
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      onClick={() => onDelete(rule.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

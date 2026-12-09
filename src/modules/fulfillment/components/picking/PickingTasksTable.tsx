/**
 * Warehouse Picking Tasks Table Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/picking/PickingTasksTable
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateFulfillmentEnum } from '../../utils/fulfillment-i18n';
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
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Search, ClipboardCheck, Play, CheckCircle2, User, Warehouse } from 'lucide-react';
import type { PickingTaskStatus } from '../../types/fulfillment.types';

export interface PickingTaskRow {
  id: string;
  taskNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  warehouseId: string;
  warehouseName: string;
  status: PickingTaskStatus;
  assignedToEmployeeName?: string | null;
  itemsCount: number;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

interface PickingTasksTableProps {
  tasks: PickingTaskRow[];
  isLoading?: boolean;
  warehouses?: Array<{ id: string; name: string }>;
  onExecutePicking: (task: PickingTaskRow) => void;
  onAssignPicker?: (taskId: string) => void;
}

export const PickingTasksTable: React.FC<PickingTasksTableProps> = ({
  tasks,
  isLoading = false,
  warehouses = [],
  onExecutePicking,
  onAssignPicker,
}) => {
  const { t } = useTranslation('fulfillment');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.taskNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      task.fulfillmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (task.assignedToEmployeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

    const matchesWarehouse =
      selectedWarehouseId === 'ALL' || task.warehouseId === selectedWarehouseId;
    const matchesStatus =
      selectedStatus === 'ALL' || task.status === selectedStatus;

    return matchesSearch && matchesWarehouse && matchesStatus;
  });

  const getStatusBadge = (status: PickingTaskStatus) => {
    const label = translateFulfillmentEnum(t, 'pickingStatuses', status);
    switch (status) {
      case 'PENDING':
        return <Badge variant="outline">{label}</Badge>;
      case 'ASSIGNED':
        return <Badge variant="secondary">{label}</Badge>;
      case 'IN_PROGRESS':
        return <Badge variant="default" className="bg-amber-600">{label}</Badge>;
      case 'COMPLETED':
        return <Badge variant="default" className="bg-emerald-600">{label}</Badge>;
      case 'CANCELLED':
        return <Badge variant="destructive">{label}</Badge>;
      default:
        return <Badge variant="outline">{label}</Badge>;
    }
  };

  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              {t('components.pickingTable.title')}
            </CardTitle>
            <CardDescription>
              {t('components.pickingTable.description')}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {warehouses.length > 0 && (
              <Select value={selectedWarehouseId} onValueChange={setSelectedWarehouseId}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder={t('common.allWarehouses')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('common.allWarehouses')}</SelectItem>
                  {warehouses.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder={t('common.allStatuses')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('common.allStatuses')}</SelectItem>
                <SelectItem value="PENDING">{t('pickingStatuses.PENDING')}</SelectItem>
                <SelectItem value="ASSIGNED">{t('pickingStatuses.ASSIGNED')}</SelectItem>
                <SelectItem value="IN_PROGRESS">{t('pickingStatuses.IN_PROGRESS')}</SelectItem>
                <SelectItem value="COMPLETED">{t('pickingStatuses.COMPLETED')}</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative w-full sm:w-56">
              <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('components.pickingTable.searchPlaceholder')}
                className="ps-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center py-12 text-muted-foreground">
            {t('components.pickingTable.loading')}
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
            <ClipboardCheck className="h-10 w-10 mb-2 text-muted-foreground/50" />
            <p className="font-medium">{t('components.pickingTable.emptyTitle')}</p>
            <p className="text-sm">{t('components.pickingTable.emptyDesc')}</p>
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.pickingTable.columns.taskNo')}</TableHead>
                  <TableHead>{t('components.pickingTable.columns.fulfillmentNo')}</TableHead>
                  <TableHead>{t('components.pickingTable.columns.warehouse')}</TableHead>
                  <TableHead>{t('components.pickingTable.columns.items')}</TableHead>
                  <TableHead>{t('components.pickingTable.columns.assignee')}</TableHead>
                  <TableHead>{t('components.pickingTable.columns.status')}</TableHead>
                  <TableHead className="text-end">{t('components.pickingTable.columns.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTasks.map((task) => (
                  <TableRow key={task.id} className="hover:bg-muted/50">
                    <TableCell className="font-semibold text-primary" dir="ltr">
                      {task.taskNumber}
                    </TableCell>
                    <TableCell className="font-medium" dir="ltr">
                      {task.fulfillmentNumber}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 text-sm">
                        <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{task.warehouseName}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t('components.pickingTable.itemsCount', { count: task.itemsCount })}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {task.assignedToEmployeeName ? (
                        <div className="flex items-center gap-1.5 text-sm font-medium">
                          <User className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{task.assignedToEmployeeName}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">
                          {t('common.unassigned')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{getStatusBadge(task.status)}</TableCell>
                    <TableCell className="text-end">
                      {task.status !== 'COMPLETED' && task.status !== 'CANCELLED' ? (
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => onExecutePicking(task)}
                        >
                          <Play className="h-3.5 w-3.5" />
                          {task.status === 'IN_PROGRESS'
                            ? t('components.pickingTable.resumeBtn')
                            : t('components.pickingTable.startPickBtn')}
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled className="gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />{' '}
                          {t('components.pickingTable.doneBtn')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

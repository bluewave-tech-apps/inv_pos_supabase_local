/**
 * Desktop Physical Count Entry Table Component
 * Feature: 019-stock-count-management (T036)
 */

import React, { useState } from 'react';
import type { BlindCountTaskItemDTO, SupervisorCountItemDTO } from '../../types/stock-count.types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { CheckCircle2, Save, EyeOff } from 'lucide-react';
import { formatQty4 } from '../../utils/count-math';

interface CountEntryTableProps {
  tasks: Array<BlindCountTaskItemDTO | SupervisorCountItemDTO>;
  isBlindCount: boolean;
  onSaveRow: (taskId: string, inventoryItemId: string, physicalQty: string) => Promise<void>;
  isLoading?: boolean;
}

export const CountEntryTable: React.FC<CountEntryTableProps> = ({
  tasks,
  isBlindCount,
  onSaveRow,
  isLoading = false,
}) => {
  const [editedQuantities, setEditedQuantities] = useState<Record<string, string>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);

  const handleQtyChange = (taskId: string, val: string) => {
    setEditedQuantities((prev) => ({ ...prev, [taskId]: val }));
  };

  const handleSave = async (task: BlindCountTaskItemDTO) => {
    const qty = editedQuantities[task.id] ?? task.countedQuantity ?? '0.0000';
    setSavingRowId(task.id);
    try {
      await onSaveRow(task.id, task.inventoryItemId, formatQty4(qty));
    } finally {
      setSavingRowId(null);
    }
  };

  return (
    <div className="border rounded-lg overflow-hidden bg-card shadow-sm">
      <div className="p-4 border-b flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">Floor Count Item List</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Record physical on-shelf quantities directly into the verified count registry.
          </p>
        </div>
        {isBlindCount && (
          <Badge variant="secondary" className="flex items-center gap-1">
            <EyeOff className="w-3.5 h-3.5" /> Blind Count (Expected System Figures Suppressed)
          </Badge>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Product / SKU</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Batch</TableHead>
            <TableHead>UOM</TableHead>
            <TableHead className="w-40 text-right">Physical Count</TableHead>
            <TableHead className="w-24 text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => {
            const currentVal = editedQuantities[task.id] ?? task.countedQuantity ?? '';
            const isSaving = savingRowId === task.id;

            return (
              <TableRow key={task.id} className="hover:bg-muted/40">
                <TableCell>
                  <div className="font-medium text-foreground">{task.productName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{task.sku}</div>
                </TableCell>

                <TableCell>
                  {task.locationCode ? (
                    <Badge variant="outline" className="text-xs">
                      {task.locationCode}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>

                <TableCell>
                  {task.batchNumber ? (
                    <span className="text-xs font-mono">{task.batchNumber}</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>

                <TableCell className="text-xs text-muted-foreground">
                  {task.unitOfMeasure}
                </TableCell>

                <TableCell className="text-right">
                  <Input
                    type="number"
                    step="0.0001"
                    min="0"
                    value={currentVal}
                    placeholder="0.0000"
                    onChange={(e) => handleQtyChange(task.id, e.target.value)}
                    className="h-8 w-32 ml-auto text-right font-mono text-sm"
                  />
                </TableCell>

                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant={task.isCounted ? 'outline' : 'default'}
                    onClick={() => handleSave(task)}
                    disabled={isLoading || isSaving}
                    className="h-8 px-2 text-xs"
                  >
                    {isSaving ? (
                      'Saving...'
                    ) : task.isCounted ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};

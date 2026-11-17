/**
 * Route: /inventory/count/execute/$sessionId (Mobile Barcode & Desktop Count Execution)
 * Feature: 019-stock-count-management (T037)
 */

import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MobileCountScanner } from '@/modules/stock-count/components/execution/MobileCountScanner';
import { CountEntryTable } from '@/modules/stock-count/components/execution/CountEntryTable';
import {
  ArrowLeft,
  ScanBarcode,
  Table as TableIcon,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import type { BlindCountTaskItemDTO, SupervisorCountItemDTO } from '@/modules/stock-count/types/stock-count.types';

export const Route = createFileRoute('/inventory/count/execute/$sessionId' as any)({
  component: StockCountExecutionPage,
});

function StockCountExecutionPage() {
  const { sessionId } = useParams({ strict: false }) as { sessionId: string };
  const navigate = useNavigate();

  const [mode, setMode] = useState<'SCANNER' | 'TABLE'>('SCANNER');
  const [tasks, setTasks] = useState<Array<BlindCountTaskItemDTO | SupervisorCountItemDTO>>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchTasks = async () => {
    setIsLoading(true);
    try {
      const { getSessionTasksServerFn } = await import('@/modules/stock-count/api/count-execution.server');
      const data = await getSessionTasksServerFn({
        data: {
          sessionId,
          hasSupervisorPrivileges: false, // Standard counter blind count mode
        },
      });
      setTasks(data);
    } catch {
      // Empty fallback
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [sessionId]);

  const handleResolveBarcode = async (barcode: string) => {
    const { resolveBarcodeTargetServerFn } = await import('@/modules/stock-count/api/count-execution.server');
    const res = await resolveBarcodeTargetServerFn({
      data: {
        barcode,
        warehouseId: '1',
        sessionId,
      },
    });

    if (res.found && res.inventoryItemId) {
      return {
        inventoryItemId: res.inventoryItemId,
        sku: res.sku!,
        productName: res.productName!,
        barcode: res.barcode,
        unitOfMeasure: res.unitOfMeasure!,
        requiresSerial: res.requiresSerial!,
        requiresBatch: res.requiresBatch!,
      };
    }
    return null;
  };

  const handleSubmitCount = async (params: {
    inventoryItemId: string;
    physicalQuantity: string;
    scannedBarcode?: string;
    locationId?: string | null;
    batchId?: string | null;
  }) => {
    const { submitCountEntryServerFn } = await import('@/modules/stock-count/api/count-execution.server');
    await submitCountEntryServerFn({
      data: {
        data: {
          sessionId,
          inventoryItemId: params.inventoryItemId,
          physicalQuantity: params.physicalQuantity,
          scannedBarcode: params.scannedBarcode,
          locationId: params.locationId,
          batchId: params.batchId,
          roundNumber: 1,
        },
        counterEmployeeId: '1',
      },
    });
    await fetchTasks();
  };

  return (
    <div className="container mx-auto max-w-5xl p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-muted-foreground mb-1"
            onClick={() => navigate({ to: `/inventory/count/${sessionId}` })}
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to Session Details
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Count Execution</h1>
            <Badge variant="secondary" className="flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" /> Blind Count
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Scan physical barcodes or enter counted shelf quantities. Expected system stock is suppressed.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2 bg-muted p-1 rounded-lg border">
          <Button
            size="sm"
            variant={mode === 'SCANNER' ? 'default' : 'ghost'}
            onClick={() => setMode('SCANNER')}
            className="h-8 text-xs flex items-center gap-1.5"
          >
            <ScanBarcode className="w-3.5 h-3.5" /> Mobile Scanner
          </Button>
          <Button
            size="sm"
            variant={mode === 'TABLE' ? 'default' : 'ghost'}
            onClick={() => setMode('TABLE')}
            className="h-8 text-xs flex items-center gap-1.5"
          >
            <TableIcon className="w-3.5 h-3.5" /> Workstation Table
          </Button>
        </div>
      </div>

      {mode === 'SCANNER' ? (
        <MobileCountScanner
          sessionId={sessionId}
          warehouseId="1"
          onResolveBarcode={handleResolveBarcode}
          onSubmitCount={handleSubmitCount}
          isLoading={isLoading}
        />
      ) : (
        <CountEntryTable
          tasks={tasks}
          isBlindCount={true}
          onSaveRow={async (taskId, itemId, qty) => {
            await handleSubmitCount({ inventoryItemId: itemId, physicalQuantity: qty });
          }}
          isLoading={isLoading}
        />
      )}
    </div>
  );
}

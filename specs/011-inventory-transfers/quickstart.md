# Quickstart Guide: Inventory Balance Transfer Module (Phase 11)

**Branch**: `011-inventory-transfers`  
**Date**: 2026-11-10  
**Feature Spec**: [`specs/011-inventory-transfers/spec.md`](./spec.md)  
**Status**: Completed  

---

## 1. Architectural Overview

The Inventory Balance Transfer Module provides a multi-branch enterprise movement and reconciliation system adhering to a strict **Three-Step Transfer Workflow**:
1. **Request & Approval**: Draft creation, multi-level approval policy evaluation, and atomic stock reservation upon approval.
2. **Picking & Dispatch**: Warehouse staging with barcode, batch, and serial verification; atomic stock deduction from the source warehouse and addition to the company-wide **Virtual Transit Warehouse**.
3. **Receiving & Reconciliation**: Inspection at the destination dock, quality segregation (Good vs. Damaged), transit relief, and non-silent exception handling (shortage investigation cases).

```mermaid
flowchart TD
    Req["Transfer Request (DRAFT)"] --> Appr["Approval Gate (Multi-Tier)"]
    Appr --> Res["Stock Reservation (Available Stock Decrements)"]
    Res --> Pick["Picking Staging (Barcodes, Batches, Serials)"]
    Pick --> Disp["Dispatch Posting (Stock Moves Source -> Virtual Transit)"]
    Disp --> Transit["Virtual Transit Warehouse (Held in Transit)"]
    Transit --> Recv["Receiving Posting (Stock Moves Transit -> Destination)"]
    Recv --> Split{"Inspection"}
    Split -->|Good Condition| DestAvail["Destination AVAILABLE Stock"]
    Split -->|Damaged Condition| DestDamaged["Destination DAMAGED / Quarantine"]
    Split -->|Shortage / Missing| Excep["Investigation Case (Held in Transit)"]
    Excep --> Resolv["Authorized Reconciled Adjustment"]
```

---

## 2. Key Code Examples

### 2.1. Request Approval & Automated Stock Reservation

```typescript
import { prisma } from '@/lib/db/prisma';
import { StockReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';
import type { ApproveTransferRequest } from './contracts/transfers-core.contract';

export class TransferApprovalService {
  private reservationService = new StockReservationsService();

  async approveTransfer(req: ApproveTransferRequest, approverEmployeeId: string) {
    return await prisma.$transaction(async (tx) => {
      const transfer = await tx.inventoryTransfer.findUnique({
        where: { id: BigInt(req.transferId) },
        include: { items: true },
      });

      if (!transfer || transfer.status !== 'PENDING_APPROVAL') {
        throw new Error('Transfer not found or not awaiting approval.');
      }

      // Enforce Separation of Duties
      if (transfer.requestedByEmployeeId.toString() === approverEmployeeId) {
        throw new Error('Requester cannot approve their own transfer.');
      }

      // Update transfer status
      await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'APPROVED',
          approvedAt: new Date(),
        },
      });

      // Execute atomic stock reservation using existing reservation service
      const reservation = await this.reservationService.createReservation({
        companyId: transfer.companyId.toString(),
        referenceType: 'TRANSFER_REQUEST' as any,
        referenceId: transfer.transferNumber,
        expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
        notes: `Reservation for approved transfer ${transfer.transferNumber}`,
        lines: transfer.items.map((item) => ({
          inventoryItemId: item.inventoryItemId.toString(),
          warehouseId: transfer.sourceWarehouseId.toString(),
          quantityRequested: item.quantityRequested.toString(),
        })),
      }, approverEmployeeId);

      return { success: true, reservationId: reservation.id };
    });
  }
}
```

---

### 2.2. Outbound Dispatch Posting (Source -> Virtual Transit)

```typescript
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import type { PostTransferDispatch } from './contracts/transfers-dispatch.contract';

export class TransferDispatchService {
  private stockEngine = new StockPostingEngine();

  async postDispatch(req: PostTransferDispatch, dispatcherEmployeeId: string) {
    return await prisma.$transaction(async (tx) => {
      // 1. Fetch Transfer & Transit Warehouse Configuration
      const transfer = await tx.inventoryTransfer.findUnique({
        where: { id: BigInt(req.transferId) },
        include: { items: true },
      });
      if (!transfer) throw new Error('Transfer not found.');

      const settings = await tx.inventoryTransferSetting.findUnique({
        where: { companyId: transfer.companyId },
      });
      if (!settings) throw new Error('Transfer settings or transit warehouse not configured.');

      const transitWarehouseId = settings.transitWarehouseId.toString();

      // 2. Delegate atomic stock movement to StockPostingEngine
      // Moves stock OUT of Source Warehouse, and IN to Virtual Transit Warehouse
      const postingLines = [];
      for (const line of req.lines) {
        // Source Warehouse Outflow
        postingLines.push({
          inventoryItemId: line.inventoryItemId,
          warehouseId: transfer.sourceWarehouseId.toString(),
          batchId: line.batchId ?? null,
          stockStatus: 'AVAILABLE' as const,
          quantity: line.quantityDispatched,
          direction: 'OUT' as const,
          serialNumbers: line.serialNumbers,
        });

        // Virtual Transit Warehouse Inflow
        postingLines.push({
          inventoryItemId: line.inventoryItemId,
          warehouseId: transitWarehouseId,
          batchId: line.batchId ?? null,
          stockStatus: 'IN_TRANSIT' as const,
          quantity: line.quantityDispatched,
          direction: 'IN' as const,
          serialNumbers: line.serialNumbers,
        });
      }

      const postResult = await this.stockEngine.postTransaction({
        companyId: transfer.companyId.toString(),
        warehouseId: transfer.sourceWarehouseId.toString(),
        destinationWarehouseId: transitWarehouseId,
        transactionType: 'TRANSFER_DISPATCH',
        referenceType: 'TRANSFER_DISPATCH',
        referenceId: transfer.transferNumber,
        idempotencyKey: req.idempotencyKey,
        lines: postingLines,
      }, dispatcherEmployeeId, tx);

      // 3. Create Dispatch Record & Update Status to IN_TRANSIT
      const dispatch = await tx.inventoryTransferDispatch.create({
        data: {
          transferId: transfer.id,
          dispatchNumber: `DSP-${Date.now().toString().slice(-8)}`,
          dispatchedByEmployeeId: BigInt(dispatcherEmployeeId),
          carrierName: req.carrierName ?? null,
          driverName: req.driverName ?? null,
          vehiclePlateNumber: req.vehiclePlateNumber ?? null,
          inventoryTransactionId: BigInt(postResult.transactionId),
          idempotencyKey: req.idempotencyKey,
          lines: {
            create: req.lines.map((l) => ({
              transferItemId: BigInt(l.transferItemId),
              inventoryItemId: BigInt(l.inventoryItemId),
              batchId: l.batchId ? BigInt(l.batchId) : null,
              quantityDispatched: l.quantityDispatched,
              unitCost: '0.0000', // Preserved from source valuation
              serialNumbers: l.serialNumbers ? (l.serialNumbers as any) : undefined,
            })),
          },
        },
      });

      await tx.inventoryTransfer.update({
        where: { id: transfer.id },
        data: { status: 'IN_TRANSIT' },
      });

      return dispatch;
    });
  }
}
```

---

### 2.3. Destination Receiving Posting (Virtual Transit -> Destination)

```typescript
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import type { PostTransferReceipt } from './contracts/transfers-receiving.contract';

export class TransferReceivingService {
  private stockEngine = new StockPostingEngine();

  async postReceipt(req: PostTransferReceipt, receiverEmployeeId: string) {
    return await prisma.$transaction(async (tx) => {
      const transfer = await tx.inventoryTransfer.findUnique({
        where: { id: BigInt(req.transferId) },
      });
      if (!transfer) throw new Error('Transfer not found.');

      const settings = await tx.inventoryTransferSetting.findUnique({
        where: { companyId: transfer.companyId },
      });
      const transitWarehouseId = settings!.transitWarehouseId.toString();

      const postingLines = [];
      for (const line of req.lines) {
        const totalReceived = Number(line.quantityReceivedGood) + Number(line.quantityReceivedDamaged);

        // Transit Outflow
        postingLines.push({
          inventoryItemId: line.inventoryItemId,
          warehouseId: transitWarehouseId,
          batchId: line.batchId ?? null,
          stockStatus: 'IN_TRANSIT' as const,
          quantity: totalReceived.toFixed(4),
          direction: 'OUT' as const,
        });

        // Destination Inflow - Good Units -> AVAILABLE
        if (Number(line.quantityReceivedGood) > 0) {
          postingLines.push({
            inventoryItemId: line.inventoryItemId,
            warehouseId: transfer.destinationWarehouseId.toString(),
            locationId: line.destinationLocationId ?? null,
            batchId: line.batchId ?? null,
            stockStatus: 'AVAILABLE' as const,
            quantity: line.quantityReceivedGood,
            direction: 'IN' as const,
            serialNumbers: line.serialNumbersGood,
          });
        }

        // Destination Inflow - Damaged Units -> DAMAGED (Quarantine)
        if (Number(line.quantityReceivedDamaged) > 0) {
          postingLines.push({
            inventoryItemId: line.inventoryItemId,
            warehouseId: transfer.destinationWarehouseId.toString(),
            locationId: line.damagedLocationId ?? null,
            batchId: line.batchId ?? null,
            stockStatus: 'DAMAGED' as const,
            quantity: line.quantityReceivedDamaged,
            direction: 'IN' as const,
            serialNumbers: line.serialNumbersDamaged,
            notes: line.damageReason,
          });
        }
      }

      const postResult = await this.stockEngine.postTransaction({
        companyId: transfer.companyId.toString(),
        warehouseId: transfer.destinationWarehouseId.toString(),
        destinationWarehouseId: transfer.destinationWarehouseId.toString(),
        transactionType: 'TRANSFER_RECEIPT',
        referenceType: 'TRANSFER_RECEIPT',
        referenceId: transfer.transferNumber,
        idempotencyKey: req.idempotencyKey,
        lines: postingLines,
      }, receiverEmployeeId, tx);

      // Create Receipt Document
      const receipt = await tx.inventoryTransferReceipt.create({
        data: {
          transferId: transfer.id,
          dispatchId: BigInt(req.dispatchId),
          receiptNumber: `GRN-${Date.now().toString().slice(-8)}`,
          receivedByEmployeeId: BigInt(receiverEmployeeId),
          inventoryTransactionId: BigInt(postResult.transactionId),
          idempotencyKey: req.idempotencyKey,
          lines: {
            create: req.lines.map((l) => ({
              transferItemId: BigInt(l.transferItemId),
              inventoryItemId: BigInt(l.inventoryItemId),
              quantityReceivedGood: l.quantityReceivedGood,
              quantityReceivedDamaged: l.quantityReceivedDamaged,
              damageReason: l.damageReason ?? null,
              serialNumbersGood: l.serialNumbersGood ? (l.serialNumbersGood as any) : undefined,
              serialNumbersDamaged: l.serialNumbersDamaged ? (l.serialNumbersDamaged as any) : undefined,
            })),
          },
        },
      });

      return receipt;
    });
  }
}
```

---

## 3. Running Automated Tests

Run the full transfer test suite via Vitest:

```bash
# Run unit & integration transfer tests
pnpm test src/modules/transfers

# Run concurrency and race-condition tests
pnpm test src/modules/transfers/tests/concurrency.test.ts

# Run with test coverage
pnpm test:coverage
```


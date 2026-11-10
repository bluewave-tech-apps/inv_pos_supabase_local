# Quickstart Guide: Enterprise Transactions Management System (Phase 10)

**Branch**: `010-transactions-management`  
**Date**: 2026-11-09  
**Feature Spec**: [`specs/010-transactions-management/spec.md`](./spec.md)  
**Status**: Completed  

---

## 1. Architectural Overview

The Transactions Management System provides the unified ERP transaction backbone connecting:
1. **POS Operations**: Cashier checkout, multi-tender split payments, cash drawer float, and shift reconciliation.
2. **Sales Management**: Internal B2B sales orders, reservations, split warehouse fulfillment, and invoicing.
3. **Returns & Exchanges**: Condition inspection (`GOOD`, `DAMAGED`, `DEFECTIVE`), multi-disposition routing, and linked product trade-ins.
4. **Purchasing Receipts & Returns**: Supplier receipts integrated with the central stock posting engine and vendor return credit notes.
5. **Financial Balances**: Real-time customer and supplier aging balances derived from immutable payments and allocations.
6. **Print & Audit Subsystem**: Concurrency-safe sequence numbering, thermal / A4 layouts, and reprint watermarking.

```mermaid
flowchart LR
    POS["POS Terminal"] --> TE["Transaction Engine"]
    Sales["Sales Order"] --> TE
    Returns["Sales Returns"] --> TE
    Purchasing["Purchasing Goods Receipt"] --> TE
    
    TE --> SPE["StockPostingEngine<br/>(Existing Core)"]
    TE --> Fin["Payment & Balances Service"]
    TE --> Print["Sequence & Printing Service"]
    
    SPE --> Bal["stock_balances<br/>(Pessimistic Locks)"]
    SPE --> Ledger["inventory_ledger_entries<br/>(Immutable)"]
```

---

## 2. Key Code Examples

### 2.1. Executing an Atomic POS Checkout

```typescript
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service';
import type { POSCheckoutRequest, POSCheckoutResponse } from '@/modules/pos/types/pos.types';

export class POSSalesService {
  private stockEngine = new StockPostingEngine();
  private sequenceService = new DocumentSequenceService();

  async processCheckout(req: POSCheckoutRequest, actorEmployeeId: string): Promise<POSCheckoutResponse> {
    // 1. Check idempotency
    const existing = await prisma.salesInvoice.findUnique({
      where: { idempotencyKey: req.idempotencyKey },
    });
    if (existing) {
      return this.buildExistingCheckoutResponse(existing);
    }

    // 2. Generate Concurrency-Safe Sequence Number
    const invoiceNumber = await this.sequenceService.nextNumber({
      companyId: req.companyId,
      branchId: req.branchId,
      terminalId: req.posTerminalId,
      documentType: 'SALES_INVOICE',
    });

    // 3. Atomic Database Transaction with Stock & Financial Posting
    return await prisma.$transaction(async (tx) => {
      // 3a. Create Sales Invoice Header
      const invoice = await tx.salesInvoice.create({
        data: {
          companyId: BigInt(req.companyId),
          branchId: BigInt(req.branchId),
          warehouseId: BigInt(req.warehouseId),
          posTerminalId: req.posTerminalId,
          posSessionId: BigInt(req.posSessionId),
          customerId: req.customerId ? BigInt(req.customerId) : null,
          invoiceNumber,
          invoiceDate: new Date(),
          status: 'POSTED',
          paymentStatus: 'PAID',
          subtotal: req.subtotal,
          grandTotal: req.grandTotal,
          paidAmount: req.grandTotal,
          outstandingAmount: '0.0000',
          idempotencyKey: req.idempotencyKey,
          cashierEmployeeId: BigInt(actorEmployeeId),
        },
      });

      // 3b. Delegate Stock Deduction to Central StockPostingEngine
      const stockResult = await this.stockEngine.postTransaction({
        companyId: req.companyId,
        warehouseId: req.warehouseId,
        transactionType: 'SALES_ISSUE',
        referenceType: 'SALES_INVOICE',
        referenceId: invoice.id.toString(),
        idempotencyKey: `stock_tx_${req.idempotencyKey}`,
        lines: req.items.map((i) => ({
          warehouseId: req.warehouseId,
          inventoryItemId: i.inventoryItemId,
          quantity: i.quantity,
          direction: 'OUT',
          stockStatus: 'AVAILABLE',
        })),
      }, actorEmployeeId);

      // Link inventory transaction to invoice
      await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: { inventoryTransactionId: BigInt(stockResult.transactionId) },
      });

      // 3c. Record Payment Transactions and Allocations
      for (const p of req.payments) {
        const payment = await tx.paymentTransaction.create({
          data: {
            companyId: BigInt(req.companyId),
            branchId: BigInt(req.branchId),
            paymentNumber: await this.sequenceService.nextNumber({ companyId: req.companyId, documentType: 'PAYMENT' }),
            paymentType: 'CUSTOMER_PAYMENT',
            paymentMethod: p.paymentMethod,
            amount: p.amount,
            posSessionId: BigInt(req.posSessionId),
            status: 'COMPLETED',
            receivedByEmployeeId: BigInt(actorEmployeeId),
          },
        });

        await tx.paymentAllocation.create({
          data: {
            paymentTransactionId: payment.id,
            salesInvoiceId: invoice.id,
            allocatedAmount: p.amount,
          },
        });
      }

      return this.renderReceipt(invoice);
    });
  }
}
```

---

### 2.2. Processing a Sales Return with Product Inspection & Disposition

```typescript
// Good items return to SELLABLE; Damaged items route to DAMAGED stock status
const stockLines = returnLines.map((line) => {
  const isSellable = line.condition === 'GOOD' && line.disposition === 'RESTOCK_SELLABLE';
  return {
    warehouseId: line.destinationWarehouseId,
    inventoryItemId: line.inventoryItemId,
    quantity: line.quantity,
    direction: 'IN' as const,
    stockStatus: isSellable ? ('AVAILABLE' as const) : ('DAMAGED' as const),
  };
});

await stockEngine.postTransaction({
  companyId,
  warehouseId,
  transactionType: 'SALES_RETURN',
  referenceType: 'SALES_RETURN',
  referenceId: salesReturn.id.toString(),
  idempotencyKey: `stock_ret_${salesReturn.id}`,
  lines: stockLines,
}, actorEmployeeId);
```

---

## 3. Developer Testing Commands

Run the test suite using Vitest:

```bash
# Run unit and schema validation tests
pnpm test src/tests/transactions

# Run concurrency and row-lock stress tests
pnpm test src/tests/transactions/concurrency.test.ts

# Run end-to-end POS checkout test
pnpm test src/tests/pos/checkout.test.ts
```


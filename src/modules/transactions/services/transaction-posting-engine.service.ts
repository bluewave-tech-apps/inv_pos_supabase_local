/**
 * Central Transaction Posting Engine Facade
 * Orchestrates commercial document validation, delegates physical stock locking
 * and ledger generation to StockPostingEngine, writes outbox events, and records audit logs.
 * Feature: 010-transactions-management (T011)
 * @module modules/transactions/services/transaction-posting-engine.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { StockPostingEngine } from '@/modules/stock-balance/services/stock-posting-engine.service';
import type {
  PostInventoryTransactionRequest,
  PostInventoryTransactionResult,
  PostTransactionLineInput,
  ReverseTransactionRequest,
  StockStatus,
} from '@/modules/stock-balance/types/stock-balance.types';
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { TransactionAuditService } from './transaction-audit.service';
import type {
  ReturnDisposition,
  ReturnProductCondition,
} from '../types/transactions.types';

export interface PostSalesIssueInput {
  companyId: string;
  warehouseId: string;
  salesInvoiceId: string;
  invoiceNumber: string;
  idempotencyKey: string;
  actorEmployeeId?: string;
  allowNegativeOverride?: boolean;
  lines: Array<{
    inventoryItemId: string;
    warehouseId?: string;
    locationId?: string | null;
    batchId?: string | null;
    quantity: string;
    unitCost?: string | null;
    serialNumbers?: string[];
    notes?: string;
  }>;
}

export interface PostSalesReturnStockInput {
  companyId: string;
  warehouseId: string;
  salesReturnId: string;
  returnNumber: string;
  idempotencyKey: string;
  actorEmployeeId?: string;
  lines: Array<{
    inventoryItemId: string;
    destinationWarehouseId: string;
    destinationLocationId?: string | null;
    batchId?: string | null;
    quantity: string;
    condition: ReturnProductCondition;
    disposition: ReturnDisposition;
    unitCost?: string | null;
    serialNumbers?: string[];
    notes?: string;
  }>;
}

export interface PostPurchaseReturnStockInput {
  companyId: string;
  warehouseId: string;
  purchaseReturnId: string;
  returnNumber: string;
  idempotencyKey: string;
  actorEmployeeId?: string;
  lines: Array<{
    inventoryItemId: string;
    warehouseId: string;
    locationId?: string | null;
    batchId?: string | null;
    quantity: string;
    unitCost: string;
    stockStatus?: StockStatus;
    notes?: string;
  }>;
}

export class TransactionPostingEngine {
  private stockEngine: StockPostingEngine;
  private sequenceService: DocumentSequenceService;
  private auditService: TransactionAuditService;

  constructor() {
    this.stockEngine = new StockPostingEngine();
    this.sequenceService = new DocumentSequenceService();
    this.auditService = new TransactionAuditService();
  }

  /**
   * Map a return condition & disposition to the physical StockStatus in `stock_balances`
   * Strictly prevents damaged, defective, quarantine, or expired goods from contaminating AVAILABLE stock (FR-035, SC-004)
   */
  resolveReturnStockStatus(
    condition: ReturnProductCondition,
    disposition: ReturnDisposition
  ): StockStatus {
    if (condition === 'GOOD' && disposition === 'RESTOCK_SELLABLE') {
      return 'AVAILABLE';
    }
    if (condition === 'EXPIRED') {
      return 'EXPIRED';
    }
    if (
      condition === 'QUARANTINE' ||
      disposition === 'MOVE_TO_QUARANTINE' ||
      disposition === 'WRITE_OFF_PENDING' ||
      disposition === 'SCRAP_AFTER_APPROVAL'
    ) {
      return 'QUARANTINED';
    }
    if (disposition === 'RETURN_TO_SUPPLIER') {
      return 'BLOCKED';
    }
    return 'DAMAGED';
  }

  /**
   * Delegate Sales Issue stock deduction to StockPostingEngine inside optional `tx`
   */
  async postSalesIssue(
    input: PostSalesIssueInput,
    tx?: Prisma.TransactionClient
  ): Promise<PostInventoryTransactionResult> {
    const stockLines: PostTransactionLineInput[] = input.lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      warehouseId: line.warehouseId || input.warehouseId,
      locationId: line.locationId ?? null,
      batchId: line.batchId ?? null,
      stockStatus: 'AVAILABLE',
      quantity: line.quantity,
      direction: 'OUT',
      unitCost: line.unitCost ?? null,
      serialNumbers: line.serialNumbers,
      notes: line.notes || `Sales Issue for Invoice ${input.invoiceNumber}`,
    }));

    const request: PostInventoryTransactionRequest = {
      companyId: input.companyId,
      warehouseId: input.warehouseId,
      transactionType: 'SALES_ISSUE',
      referenceType: 'SALES_INVOICE',
      referenceId: input.salesInvoiceId,
      notes: `Stock deduction for Sales Invoice ${input.invoiceNumber}`,
      idempotencyKey: `stock_si_${input.idempotencyKey}`,
      allowNegativeOverride: input.allowNegativeOverride ?? false,
      lines: stockLines,
    };

    return await this.stockEngine.postTransaction(
      request,
      input.actorEmployeeId,
      tx
    );
  }

  /**
   * Delegate Sales Return restocking to StockPostingEngine with multi-condition isolation
   */
  async postSalesReturnStock(
    input: PostSalesReturnStockInput,
    tx?: Prisma.TransactionClient
  ): Promise<PostInventoryTransactionResult> {
    const stockLines: PostTransactionLineInput[] = input.lines.map((line) => {
      const targetStatus = this.resolveReturnStockStatus(
        line.condition,
        line.disposition
      );
      return {
        inventoryItemId: line.inventoryItemId,
        warehouseId: line.destinationWarehouseId || input.warehouseId,
        locationId: line.destinationLocationId ?? null,
        batchId: line.batchId ?? null,
        stockStatus: targetStatus,
        quantity: line.quantity,
        direction: 'IN',
        unitCost: line.unitCost ?? null,
        serialNumbers: line.serialNumbers,
        notes:
          line.notes ||
          `Sales Return ${input.returnNumber} (${line.condition} -> ${line.disposition} [${targetStatus}])`,
      };
    });

    const request: PostInventoryTransactionRequest = {
      companyId: input.companyId,
      warehouseId: input.warehouseId,
      transactionType: 'SALES_RETURN',
      referenceType: 'SALES_RETURN',
      referenceId: input.salesReturnId,
      notes: `Restocking for Sales Return ${input.returnNumber}`,
      idempotencyKey: `stock_sr_${input.idempotencyKey}`,
      lines: stockLines,
    };

    return await this.stockEngine.postTransaction(
      request,
      input.actorEmployeeId,
      tx
    );
  }

  /**
   * Delegate Purchase Return stock deduction to StockPostingEngine
   */
  async postPurchaseReturnStock(
    input: PostPurchaseReturnStockInput,
    tx?: Prisma.TransactionClient
  ): Promise<PostInventoryTransactionResult> {
    const stockLines: PostTransactionLineInput[] = input.lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      warehouseId: line.warehouseId || input.warehouseId,
      locationId: line.locationId ?? null,
      batchId: line.batchId ?? null,
      stockStatus: line.stockStatus || 'AVAILABLE',
      quantity: line.quantity,
      direction: 'OUT',
      unitCost: line.unitCost,
      notes:
        line.notes ||
        `Purchase Return ${input.returnNumber} to Supplier`,
    }));

    const request: PostInventoryTransactionRequest = {
      companyId: input.companyId,
      warehouseId: input.warehouseId,
      transactionType: 'PURCHASE_RETURN',
      referenceType: 'PURCHASE_RETURN',
      referenceId: input.purchaseReturnId,
      notes: `Vendor return deduction for Purchase Return ${input.returnNumber}`,
      idempotencyKey: `stock_pr_${input.idempotencyKey}`,
      lines: stockLines,
    };

    return await this.stockEngine.postTransaction(
      request,
      input.actorEmployeeId,
      tx
    );
  }

  /**
   * Delegate direct inventory transaction posting to StockPostingEngine
   */
  async postInventoryTransaction(
    request: PostInventoryTransactionRequest,
    actorEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<PostInventoryTransactionResult> {
    return await this.stockEngine.postTransaction(request, actorEmployeeId, tx);
  }

  /**
   * Delegate inventory transaction reversal to StockPostingEngine
   */
  async reverseInventoryTransaction(
    request: ReverseTransactionRequest,
    actorEmployeeId?: string
  ): Promise<PostInventoryTransactionResult> {
    return await this.stockEngine.reverseTransaction(request, actorEmployeeId);
  }

  /**
   * Publish an event into the transactional EventOutbox
   */
  async publishOutboxEvent(
    params: {
      eventType: string;
      aggregateType: string;
      aggregateId: string;
      payload: Record<string, unknown>;
    },
    tx?: Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    return await client.eventOutbox.create({
      data: {
        eventType: params.eventType,
        aggregateType: params.aggregateType,
        aggregateId: params.aggregateId,
        payload: params.payload as Prisma.InputJsonValue,
        status: 'PENDING',
      },
    });
  }

  /**
   * Seed or retrieve standard enterprise TransactionType definitions for a company
   */
  async ensureStandardTransactionTypes(companyId: string | bigint) {
    const companyIdBigInt = BigInt(companyId);
    const defaults = [
      {
        code: 'POS_SALE',
        name: 'Point of Sale Checkout',
        category: 'SALES' as const,
        sourceModule: 'pos',
        inventoryImpact: 'OUT',
        financialImpact: 'CREDIT' as const,
        requiresApproval: false,
      },
      {
        code: 'SALES_ORDER',
        name: 'Commercial Sales Order',
        category: 'SALES' as const,
        sourceModule: 'sales',
        inventoryImpact: 'NONE',
        financialImpact: 'NONE' as const,
        requiresApproval: true,
      },
      {
        code: 'SALES_INVOICE',
        name: 'Commercial Sales Invoice',
        category: 'SALES' as const,
        sourceModule: 'sales',
        inventoryImpact: 'OUT',
        financialImpact: 'DEBIT' as const,
        requiresApproval: false,
      },
      {
        code: 'SALES_RETURN',
        name: 'Customer Sales Return',
        category: 'RETURN' as const,
        sourceModule: 'returns',
        inventoryImpact: 'IN',
        financialImpact: 'CREDIT' as const,
        requiresApproval: true,
      },
      {
        code: 'SALES_EXCHANGE',
        name: 'Product Exchange',
        category: 'RETURN' as const,
        sourceModule: 'returns',
        inventoryImpact: 'IN',
        financialImpact: 'NONE' as const,
        requiresApproval: false,
      },
      {
        code: 'PURCHASE_RETURN',
        name: 'Vendor Purchase Return',
        category: 'PURCHASING' as const,
        sourceModule: 'purchasing',
        inventoryImpact: 'OUT',
        financialImpact: 'DEBIT' as const,
        requiresApproval: true,
      },
      {
        code: 'CUSTOMER_PAYMENT',
        name: 'Customer Payment Receipt',
        category: 'FINANCIAL' as const,
        sourceModule: 'payments',
        inventoryImpact: 'NONE',
        financialImpact: 'CREDIT' as const,
        requiresApproval: false,
      },
      {
        code: 'SUPPLIER_PAYMENT',
        name: 'Supplier Payment Disbursement',
        category: 'FINANCIAL' as const,
        sourceModule: 'payments',
        inventoryImpact: 'NONE',
        financialImpact: 'DEBIT' as const,
        requiresApproval: true,
      },
      {
        code: 'TRANSFER_DISPATCH',
        name: 'Inter-Warehouse Transfer Dispatch',
        category: 'TRANSFER' as const,
        sourceModule: 'inventory',
        inventoryImpact: 'OUT',
        financialImpact: 'NONE' as const,
        requiresApproval: false,
      },
      {
        code: 'TRANSFER_RECEIPT',
        name: 'Inter-Warehouse Transfer Receipt',
        category: 'TRANSFER' as const,
        sourceModule: 'inventory',
        inventoryImpact: 'IN',
        financialImpact: 'NONE' as const,
        requiresApproval: false,
      },
    ];

    for (const def of defaults) {
      await prisma.transactionType.upsert({
        where: {
          companyId_code: {
            companyId: companyIdBigInt,
            code: def.code,
          },
        },
        update: {},
        create: {
          companyId: companyIdBigInt,
          code: def.code,
          name: def.name,
          category: def.category,
          sourceModule: def.sourceModule,
          inventoryImpact: def.inventoryImpact,
          financialImpact: def.financialImpact,
          requiresApproval: def.requiresApproval,
          supportsReversal: true,
          isActive: true,
        },
      });
    }

    return await prisma.transactionType.findMany({
      where: { companyId: companyIdBigInt, isActive: true },
      orderBy: { code: 'asc' },
    });
  }
}

export const transactionPostingEngine = new TransactionPostingEngine();


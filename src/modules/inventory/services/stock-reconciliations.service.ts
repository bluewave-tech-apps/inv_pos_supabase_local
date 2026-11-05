/**
 * Stock Reconciliation & Discrepancy Auditing Service
 * Feature: 007-stock-balance-engine (US8 / T054)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { StockPostingEngine } from './stock-posting-engine.service';
import type {
  StartReconciliationRequest,
  SubmitReconciliationCountsRequest,
  ApproveReconciliationAdjustmentRequest,
  ReconciliationDTO,
  ReconciliationLineDTO,
  ReconciliationStatus,
  StockStatus,
  TransactionDirection,
  PostTransactionLineInput,
} from '../types/stock-balance.types';

export class StockReconciliationsService {
  private postingEngine = new StockPostingEngine();

  /**
   * Run automated non-locking reconciliation comparing cached stock_balances against SUM(inventory_ledger_entries)
   */
  async startReconciliation(
    request: StartReconciliationRequest,
    actorEmployeeId?: string
  ): Promise<ReconciliationDTO> {
    const companyIdBigInt = BigInt(request.companyId);
    const warehouseIdBigInt = BigInt(request.warehouseId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const warehouse = await prisma.warehouse.findUniqueOrThrow({
      where: { id: warehouseIdBigInt },
    });

    // 1. Fetch current cached balances
    const balanceWhere: any = {
      companyId: companyIdBigInt,
      warehouseId: warehouseIdBigInt,
    };
    if (request.inventoryItemIds && request.inventoryItemIds.length > 0) {
      balanceWhere.inventoryItemId = {
        in: request.inventoryItemIds.map((id) => BigInt(id)),
      };
    }

    const balances = await prisma.stockBalance.findMany({
      where: balanceWhere,
      include: {
        inventoryItem: {
          include: {
            productVariant: {
              include: { product: true },
            },
          },
        },
        location: true,
        batch: true,
      },
    });

    // 2. Compute ledger sums via non-locking raw aggregation
    const ledgerAggregates: any[] = await prisma.$queryRaw`
      SELECT 
        inventory_item_id,
        location_id,
        batch_id,
        stock_status,
        COALESCE(SUM(quantity_in), 0.0000) - COALESCE(SUM(quantity_out), 0.0000) as net_ledger_on_hand
      FROM public.inventory_ledger_entries
      WHERE company_id = ${companyIdBigInt}
        AND warehouse_id = ${warehouseIdBigInt}
      GROUP BY inventory_item_id, location_id, batch_id, stock_status
    `;

    // Map aggregates by composite key
    const ledgerMap = new Map<string, Decimal>();
    for (const row of ledgerAggregates) {
      const key = `${row.inventory_item_id}_${row.location_id ?? 'null'}_${row.batch_id ?? 'null'}_${row.stock_status}`;
      ledgerMap.set(key, new Decimal(row.net_ledger_on_hand.toString()));
    }

    // 3. Compare each balance row to ledger sum
    const linesToCreate: any[] = [];
    let discrepantCount = 0;

    for (const b of balances) {
      const key = `${b.inventoryItemId}_${b.locationId ?? 'null'}_${b.batchId ?? 'null'}_${b.stockStatus}`;
      const ledgerQty = ledgerMap.get(key) || new Decimal(0);
      const balanceQty = new Decimal(b.quantityOnHand.toString());
      const variance = balanceQty.minus(ledgerQty);
      const hasDiscrepancy = !variance.isZero();

      if (hasDiscrepancy) {
        discrepantCount++;
      }

      linesToCreate.push({
        inventoryItemId: b.inventoryItemId,
        locationId: b.locationId,
        batchId: b.batchId,
        stockStatus: b.stockStatus,
        balanceOnHand: balanceQty.toFixed(4),
        ledgerCalculatedOnHand: ledgerQty.toFixed(4),
        physicalCountedQty: null,
        varianceQuantity: variance.toFixed(4),
        isResolved: !hasDiscrepancy,
      });
    }

    const status: ReconciliationStatus =
      discrepantCount > 0 ? 'DISCREPANCY_DETECTED' : 'BALANCED';

    const timestamp = Date.now().toString().slice(-8);
    const rand = Math.floor(Math.random() * 900 + 100);
    const reconNumber = `REC-${timestamp}-${rand}`;

    // 4. Save reconciliation record in database
    const reconciliation = await prisma.stockReconciliation.create({
      data: {
        companyId: companyIdBigInt,
        warehouseId: warehouseIdBigInt,
        reconciliationNumber: reconNumber,
        status,
        totalItemsChecked: balances.length,
        discrepantItemsCount: discrepantCount,
        executedByEmployeeId: actorEmpIdBigInt,
        notes: request.notes ?? 'Automated balance-to-ledger mathematical audit',
        lines: {
          create: linesToCreate.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            locationId: l.locationId,
            batchId: l.batchId,
            stockStatus: l.stockStatus,
            balanceOnHand: l.balanceOnHand,
            ledgerCalculatedOnHand: l.ledgerCalculatedOnHand,
            physicalCountedQty: l.physicalCountedQty,
            varianceQuantity: l.varianceQuantity,
            isResolved: l.isResolved,
          })),
        },
      },
      include: {
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: true },
                },
              },
            },
            location: true,
            batch: true,
          },
        },
        executedByEmployee: true,
        approvedByEmployee: true,
      },
    });

    return this.mapReconciliationDto(reconciliation, warehouse.name);
  }

  /**
   * Record physical cycle count quantities against lines
   */
  async submitPhysicalCounts(
    request: SubmitReconciliationCountsRequest,
    _actorEmployeeId?: string
  ): Promise<ReconciliationDTO> {
    const reconIdBigInt = BigInt(request.reconciliationId);

    const recon = await prisma.stockReconciliation.findUniqueOrThrow({
      where: { id: reconIdBigInt },
      include: {
        lines: true,
        warehouse: true,
      },
    });

    if (recon.status === 'RESOLVED' || recon.status === 'CANCELLED') {
      throw new Error(`Cannot submit counts for reconciliation in ${recon.status} status.`);
    }

    let discrepancyCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const countInput of request.counts) {
        const line = recon.lines.find((l) => l.id.toString() === countInput.reconciliationLineId);
        if (!line) continue;

        const physicalQty = new Decimal(countInput.physicalCountedQty);
        const cachedOnHand = new Decimal(line.balanceOnHand.toString());
        const physicalVariance = physicalQty.minus(cachedOnHand);

        if (!physicalVariance.isZero()) {
          discrepancyCount++;
        }

        await tx.stockReconciliationLine.update({
          where: { id: line.id },
          data: {
            physicalCountedQty: physicalQty.toFixed(4),
            varianceQuantity: physicalVariance.toFixed(4),
            isResolved: physicalVariance.isZero(),
            notes: countInput.notes ?? line.notes,
          },
        });
      }

      await tx.stockReconciliation.update({
        where: { id: reconIdBigInt },
        data: {
          status: discrepancyCount > 0 ? 'DISCREPANCY_DETECTED' : 'BALANCED',
          discrepantItemsCount: discrepancyCount,
        },
      });
    });

    return await this.getReconciliationById(request.reconciliationId);
  }

  /**
   * Formally approve and post an authorized STOCK_RECONCILIATION adjustment transaction
   */
  async approveAndPostAdjustment(
    request: ApproveReconciliationAdjustmentRequest,
    actorEmployeeId?: string
  ): Promise<ReconciliationDTO> {
    const reconIdBigInt = BigInt(request.reconciliationId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const recon = await prisma.stockReconciliation.findUniqueOrThrow({
      where: { id: reconIdBigInt },
      include: {
        lines: {
          include: {
            inventoryItem: true,
          },
        },
        warehouse: true,
      },
    });

    if (recon.status === 'RESOLVED') {
      throw new Error(`Reconciliation ${recon.reconciliationNumber} is already resolved.`);
    }

    const unresolvedDiscrepantLines = recon.lines.filter(
      (l) => !new Decimal(l.varianceQuantity.toString()).isZero() && !l.isResolved
    );

    if (unresolvedDiscrepantLines.length === 0) {
      // Nothing to adjust
      await prisma.stockReconciliation.update({
        where: { id: reconIdBigInt },
        data: {
          status: 'RESOLVED',
          approvedByEmployeeId: actorEmpIdBigInt,
        },
      });
      return await this.getReconciliationById(request.reconciliationId);
    }

    // Build adjustment posting lines
    const postingLines: PostTransactionLineInput[] = [];

    for (const l of unresolvedDiscrepantLines) {
      // Target is physicalCountedQty if provided, otherwise authoritative ledgerCalculatedOnHand
      const target = l.physicalCountedQty
        ? new Decimal(l.physicalCountedQty.toString())
        : new Decimal(l.ledgerCalculatedOnHand.toString());
      const current = new Decimal(l.balanceOnHand.toString());
      const delta = target.minus(current);

      if (delta.isZero()) continue;

      const isPositive = delta.greaterThan(0);
      const absQty = delta.abs().toFixed(4);

      postingLines.push({
        inventoryItemId: l.inventoryItemId.toString(),
        warehouseId: recon.warehouseId.toString(),
        locationId: l.locationId ? l.locationId.toString() : null,
        batchId: l.batchId ? l.batchId.toString() : null,
        stockStatus: l.stockStatus as StockStatus,
        quantity: absQty,
        direction: (isPositive ? 'IN' : 'OUT') as TransactionDirection,
        notes: `Reconciliation variance adjustment: ${delta.toFixed(4)} (from ${current.toFixed(4)} to ${target.toFixed(4)})`,
      });
    }

    // Post formal STOCK_RECONCILIATION transaction
    const postResult = await this.postingEngine.postTransaction(
      {
        companyId: recon.companyId.toString(),
        warehouseId: recon.warehouseId.toString(),
        transactionType: 'STOCK_RECONCILIATION',
        referenceType: 'STOCK_RECONCILIATION',
        referenceId: recon.reconciliationNumber,
        notes: `Reconciliation adjustment approved: ${request.approvalNotes}`,
        idempotencyKey: request.idempotencyKey,
        lines: postingLines,
      },
      actorEmployeeId
    );

    // Update reconciliation status and link adjustment transaction
    await prisma.$transaction(async (tx) => {
      await tx.stockReconciliation.update({
        where: { id: reconIdBigInt },
        data: {
          status: 'RESOLVED',
          resolvedTransactionId: BigInt(postResult.transactionId),
          approvedByEmployeeId: actorEmpIdBigInt,
        },
      });

      await tx.stockReconciliationLine.updateMany({
        where: { reconciliationId: reconIdBigInt },
        data: { isResolved: true },
      });
    });

    return await this.getReconciliationById(request.reconciliationId);
  }

  async getReconciliationById(
    reconciliationId: string,
    _actorEmployeeId?: string
  ): Promise<ReconciliationDTO> {
    const recon = await prisma.stockReconciliation.findUniqueOrThrow({
      where: { id: BigInt(reconciliationId) },
      include: {
        warehouse: true,
        executedByEmployee: true,
        approvedByEmployee: true,
        lines: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: { product: true },
                },
              },
            },
            location: true,
            batch: true,
          },
        },
      },
    });

    return this.mapReconciliationDto(recon, recon.warehouse.name);
  }

  async listReconciliations(
    filter: {
      companyId?: string;
      warehouseId?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    },
    _actorEmployeeId?: string
  ): Promise<{ data: ReconciliationDTO[]; total: number; page: number; pageSize: number }> {
    const page = filter.page ?? 1;
    const pageSize = Math.min(filter.pageSize ?? 20, 100);
    const skip = (page - 1) * pageSize;

    const where: any = {};
    if (filter.companyId) where.companyId = BigInt(filter.companyId);
    if (filter.warehouseId) where.warehouseId = BigInt(filter.warehouseId);
    if (filter.status) where.status = filter.status;

    const [records, total] = await Promise.all([
      prisma.stockReconciliation.findMany({
        where,
        include: {
          warehouse: true,
          executedByEmployee: true,
          approvedByEmployee: true,
          lines: {
            include: {
              inventoryItem: {
                include: {
                  productVariant: {
                    include: { product: true },
                  },
                },
              },
              location: true,
              batch: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.stockReconciliation.count({ where }),
    ]);

    const data = records.map((r) => this.mapReconciliationDto(r, r.warehouse.name));
    return { data, total, page, pageSize };
  }

  private mapReconciliationDto(recon: any, warehouseName: string): ReconciliationDTO {
    const lines: ReconciliationLineDTO[] = recon.lines.map((l: any) => {
      const p = l.inventoryItem.productVariant.product;
      const v = l.inventoryItem.productVariant;
      const itemName = v.variantName !== 'Default Variant' ? `${p.name} - ${v.variantName}` : p.name;
      const variance = new Decimal(l.varianceQuantity.toString());

      return {
        id: l.id.toString(),
        inventoryItemId: l.inventoryItemId.toString(),
        inventoryCode: l.inventoryItem.inventoryCode,
        itemName,
        locationId: l.locationId ? l.locationId.toString() : null,
        locationCode: l.location ? l.location.locationCode : null,
        batchId: l.batchId ? l.batchId.toString() : null,
        batchNumber: l.batch ? l.batch.batchNumber : null,
        stockStatus: l.stockStatus,
        balanceOnHand: l.balanceOnHand.toString(),
        ledgerCalculatedOnHand: l.ledgerCalculatedOnHand.toString(),
        physicalCountedQty: l.physicalCountedQty ? l.physicalCountedQty.toString() : null,
        varianceQuantity: l.varianceQuantity.toString(),
        hasVariance: !variance.isZero(),
        isResolved: l.isResolved,
      };
    });

    return {
      id: recon.id.toString(),
      companyId: recon.companyId.toString(),
      reconciliationNumber: recon.reconciliationNumber,
      warehouseId: recon.warehouseId.toString(),
      warehouseName,
      reconciliationDate: recon.reconciliationDate.toISOString(),
      status: recon.status,
      totalItemsChecked: recon.totalItemsChecked,
      discrepantItemsCount: recon.discrepantItemsCount,
      executedByEmployeeName: recon.executedByEmployee
        ? `${recon.executedByEmployee.firstName} ${recon.executedByEmployee.lastName}`.trim()
        : null,
      approvedByEmployeeName: recon.approvedByEmployee
        ? `${recon.approvedByEmployee.firstName} ${recon.approvedByEmployee.lastName}`.trim()
        : null,
      resolvedTransactionId: recon.resolvedTransactionId
        ? recon.resolvedTransactionId.toString()
        : null,
      notes: recon.notes,
      createdAt: recon.createdAt.toISOString(),
      lines,
    };
  }
}

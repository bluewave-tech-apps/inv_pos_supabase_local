/**
 * Inventory Ledger Service
 * Module: 007-stock-balance-engine (US5 / T037) & 011-inventory-transfers Integration
 *
 * Implements:
 * - Composite keyset-paginated queries for immutable ledger entries
 * - Strict RBAC/ABAC facility scoping with scoped Virtual Transit Warehouse visibility
 * - Cost & valuation masking for unauthorized actors (DECIMAL 18,4)
 * - Source document & paired transfer-leg resolution
 * - KPI summary aggregation (including active in-transit SLA counts)
 * - Point-in-time historical balance reconstruction
 * - UTF-8 RFC-4180 CSV export
 */

import { Decimal } from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { resolveAuthorizedWarehouseScope } from '@/modules/rbac/services/operation-authorizer.server';
import { transferReportingService } from '@/modules/transfers/services/transfer-reporting.service';
import type {
  HistoricalBalanceReconstruction,
  InventoryLedgerEntryDetailDTO,
  InventoryLedgerEntryDTO,
  InventoryLedgerFilter,
  InventoryLedgerSummaryDTO,
  InventoryTransactionStatus,
  InventoryTransactionType,
  LedgerCsvExportResponse,
  MovementCategory,
  MovementSourceDocumentDTO,
  PaginatedLedgerResponse,
  ReconstructBalanceQuery,
} from '../types/stock-balance.types';

export interface LedgerServiceOptions {
  canViewCost?: boolean;
}

export interface LedgerFacilityScope {
  isAllFacilities: boolean;
  allowedWarehouseIds: bigint[];
}

const CATEGORY_TO_TYPES: Record<Exclude<MovementCategory, 'ALL'>, InventoryTransactionType[]> = {
  RECEIPTS: ['OPENING_BALANCE', 'PURCHASE_RECEIPT', 'SALES_RETURN'],
  SALES_OUTBOUND: ['SALES_ISSUE', 'PURCHASE_RETURN'],
  TRANSFERS: ['TRANSFER_DISPATCH', 'TRANSFER_RECEIPT', 'STATUS_TRANSFER'],
  ADJUSTMENTS_COUNTS: ['STOCK_ADJUSTMENT', 'STOCK_RECONCILIATION'],
  REVERSALS: ['INVENTORY_REVERSAL'],
};

interface EncodedLedgerCursor {
  d: string;
  id: string;
}

function encodeLedgerCursor(transactionDate: Date, id: bigint): string {
  const payload: EncodedLedgerCursor = {
    d: transactionDate.toISOString(),
    id: id.toString(),
  };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

function decodeLedgerCursor(cursor: string): { date: Date; id: bigint } | null {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as Partial<EncodedLedgerCursor>;
    if (parsed.d && parsed.id) {
      const date = new Date(parsed.d);
      const id = BigInt(parsed.id);
      if (!Number.isNaN(date.getTime())) {
        return { date, id };
      }
    }
  } catch {
    // Fallback below for legacy numeric cursor strings
  }
  return null;
}

function normalizeFromDate(fromDate: string): Date {
  return new Date(fromDate);
}

function normalizeToDate(toDate: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate.trim())) {
    return new Date(`${toDate.trim()}T23:59:59.999Z`);
  }
  return new Date(toDate);
}

function formatEmployeeName(
  emp?: { firstName: string; lastName: string; employeeNumber?: string } | null
): string | null {
  if (!emp) return null;
  const full = `${emp.firstName} ${emp.lastName}`.trim();
  return emp.employeeNumber ? `${full} (${emp.employeeNumber})` : full;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export class InventoryLedgerService {
  /**
   * Resolve singleton Virtual Transit Warehouse IDs for a company.
   */
  async resolveVirtualTransitWarehouseIds(companyId: bigint): Promise<bigint[]> {
    const [setting, virtualWarehouses] = await Promise.all([
      prisma.inventoryTransferSetting.findUnique({
        where: { companyId },
        select: { transitWarehouseId: true },
      }),
      prisma.warehouse.findMany({
        where: {
          branch: { companyId },
          warehouseCode: 'WH-TRANSIT-VIRTUAL',
        },
        select: { id: true },
      }),
    ]);

    const idSet = new Set<string>();
    if (setting?.transitWarehouseId) {
      idSet.add(setting.transitWarehouseId.toString());
    }
    for (const w of virtualWarehouses) {
      idSet.add(w.id.toString());
    }
    return Array.from(idSet).map((id) => BigInt(id));
  }

  /**
   * Resolve ABAC warehouse scope for ledger & movements access.
   * Merges `inventory.movements.view` and `inventory.stock.view`, with legacy primaryBranch fallback.
   */
  async resolveLedgerFacilityScope(
    companyId: bigint,
    actorEmployeeId?: bigint | null
  ): Promise<LedgerFacilityScope> {
    if (!actorEmployeeId) {
      return { isAllFacilities: true, allowedWarehouseIds: [] };
    }

    const [activeRoleCount, activeOverrideCount] = await Promise.all([
      prisma.employeeRoleAssignment.count({
        where: { employeeId: actorEmployeeId, status: 'ACTIVE' },
      }),
      prisma.userPermissionOverride.count({
        where: { employeeId: actorEmployeeId, status: 'ACTIVE' },
      }),
    ]);

    if (activeRoleCount > 0 || activeOverrideCount > 0) {
      const [movementsScope, stockScope] = await Promise.all([
        resolveAuthorizedWarehouseScope({
          requiredPermission: 'inventory.movements.view',
          employeeId: actorEmployeeId.toString(),
          throwOnDenied: false,
        }),
        resolveAuthorizedWarehouseScope({
          requiredPermission: 'inventory.stock.view',
          employeeId: actorEmployeeId.toString(),
          throwOnDenied: false,
        }),
      ]);

      const scopes = [movementsScope, stockScope].filter((s) => s.allowed);
      if (scopes.length === 0) {
        return { isAllFacilities: false, allowedWarehouseIds: [] };
      }

      const anyUnrestricted = scopes.some((s) => s.isUnrestricted);
      if (anyUnrestricted) {
        const unrestrictedScopes = scopes.filter((s) => s.isUnrestricted);
        const noDenials = unrestrictedScopes.some(
          (s) => s.deniedBranchIds.length === 0 && s.deniedWarehouseIds.length === 0
        );
        if (noDenials) {
          return { isAllFacilities: true, allowedWarehouseIds: [] };
        }

        const deniedBranches = new Set<string>();
        const deniedWarehouses = new Set<string>();
        // Intersect denials (if allowed via one permission without denial, keep allowed)
        for (const id of unrestrictedScopes[0].deniedBranchIds) deniedBranches.add(id.toString());
        for (const id of unrestrictedScopes[0].deniedWarehouseIds) deniedWarehouses.add(id.toString());
        for (const s of unrestrictedScopes.slice(1)) {
          const bSet = new Set(s.deniedBranchIds.map((x) => x.toString()));
          for (const existing of Array.from(deniedBranches)) {
            if (!bSet.has(existing)) deniedBranches.delete(existing);
          }
          const wSet = new Set(s.deniedWarehouseIds.map((x) => x.toString()));
          for (const existing of Array.from(deniedWarehouses)) {
            if (!wSet.has(existing)) deniedWarehouses.delete(existing);
          }
        }

        const warehouses = await prisma.warehouse.findMany({
          where: {
            branch: { companyId },
            ...(deniedBranches.size > 0
              ? { branchId: { notIn: Array.from(deniedBranches).map((x) => BigInt(x)) } }
              : {}),
            ...(deniedWarehouses.size > 0
              ? { id: { notIn: Array.from(deniedWarehouses).map((x) => BigInt(x)) } }
              : {}),
          },
          select: { id: true },
        });
        return {
          isAllFacilities: false,
          allowedWarehouseIds: warehouses.map((w) => w.id),
        };
      }

      const allowedBranches = new Set<string>();
      const allowedWarehouses = new Set<string>();
      const deniedBranches = new Set<string>();
      const deniedWarehouses = new Set<string>();

      for (const s of scopes) {
        for (const b of s.allowedBranchIds) allowedBranches.add(b.toString());
        for (const w of s.allowedWarehouseIds) allowedWarehouses.add(w.toString());
        for (const b of s.deniedBranchIds) deniedBranches.add(b.toString());
        for (const w of s.deniedWarehouseIds) deniedWarehouses.add(w.toString());
      }

      const orClauses: Record<string, unknown>[] = [];
      if (allowedBranches.size > 0) {
        orClauses.push({ branchId: { in: Array.from(allowedBranches).map((x) => BigInt(x)) } });
      }
      if (allowedWarehouses.size > 0) {
        orClauses.push({ id: { in: Array.from(allowedWarehouses).map((x) => BigInt(x)) } });
      }

      if (orClauses.length === 0) {
        return { isAllFacilities: false, allowedWarehouseIds: [] };
      }

      const scopedWarehouses = await prisma.warehouse.findMany({
        where: {
          branch: { companyId },
          OR: orClauses,
          ...(deniedBranches.size > 0
            ? { branchId: { notIn: Array.from(deniedBranches).map((x) => BigInt(x)) } }
            : {}),
          ...(deniedWarehouses.size > 0
            ? { id: { notIn: Array.from(deniedWarehouses).map((x) => BigInt(x)) } }
            : {}),
        },
        select: { id: true },
      });

      return {
        isAllFacilities: false,
        allowedWarehouseIds: scopedWarehouses.map((w) => w.id),
      };
    }

    // Legacy fallback when employee has no RBAC assignments/overrides
    const employee = await prisma.employee.findUnique({
      where: { id: actorEmployeeId },
      include: {
        primaryBranch: {
          include: {
            warehouses: { select: { id: true } },
          },
        },
      },
    });

    if (!employee) {
      return { isAllFacilities: true, allowedWarehouseIds: [] };
    }

    if (employee.primaryBranchId && employee.primaryBranch?.warehouses) {
      return {
        isAllFacilities: false,
        allowedWarehouseIds: employee.primaryBranch.warehouses.map((w) => w.id),
      };
    }

    return { isAllFacilities: true, allowedWarehouseIds: [] };
  }

  /**
   * Build Prisma WHERE clause honoring filters, ABAC scope, and scoped Virtual Transit visibility.
   */
  private buildLedgerWhere(
    filter: InventoryLedgerFilter,
    scope: LedgerFacilityScope,
    transitWarehouseIds: bigint[]
  ): { where: Record<string, unknown>; impossible: boolean } {
    const andConditions: Record<string, unknown>[] = [];

    if (filter.companyId) {
      andConditions.push({ companyId: BigInt(filter.companyId) });
    }

    // ABAC facility scoping with scoped Virtual Transit visibility
    if (!scope.isAllFacilities) {
      if (scope.allowedWarehouseIds.length === 0) {
        return { where: {}, impossible: true };
      }

      const transitScopeClauses: Record<string, unknown>[] = [];
      if (transitWarehouseIds.length > 0) {
        transitScopeClauses.push({
          AND: [
            { warehouseId: { in: transitWarehouseIds } },
            {
              transaction: {
                OR: [
                  { warehouseId: { in: scope.allowedWarehouseIds } },
                  { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
                  {
                    transferDispatches: {
                      some: {
                        transfer: {
                          OR: [
                            { sourceWarehouseId: { in: scope.allowedWarehouseIds } },
                            { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
                          ],
                        },
                      },
                    },
                  },
                  {
                    transferReceipts: {
                      some: {
                        transfer: {
                          OR: [
                            { sourceWarehouseId: { in: scope.allowedWarehouseIds } },
                            { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
                          ],
                        },
                      },
                    },
                  },
                  {
                    transferExceptionAdjustments: {
                      some: {
                        transfer: {
                          OR: [
                            { sourceWarehouseId: { in: scope.allowedWarehouseIds } },
                            { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            },
          ],
        });
      }

      andConditions.push({
        OR: [{ warehouseId: { in: scope.allowedWarehouseIds } }, ...transitScopeClauses],
      });
    }

    if (filter.warehouseId) {
      andConditions.push({ warehouseId: BigInt(filter.warehouseId) });
    }
    if (filter.locationId) {
      andConditions.push({ locationId: BigInt(filter.locationId) });
    }
    if (filter.inventoryItemId) {
      andConditions.push({ inventoryItemId: BigInt(filter.inventoryItemId) });
    }
    if (filter.batchId) {
      andConditions.push({ batchId: BigInt(filter.batchId) });
    }
    if (filter.stockStatus) {
      andConditions.push({ stockStatus: filter.stockStatus });
    }
    if (filter.direction) {
      andConditions.push({ direction: filter.direction });
    }
    if (filter.transactionId) {
      andConditions.push({ transactionId: BigInt(filter.transactionId) });
    }

    // Category & specific transaction type filtering
    if (filter.transactionType) {
      andConditions.push({
        transaction: { transactionType: filter.transactionType },
      });
    } else if (filter.category && filter.category !== 'ALL') {
      const types = CATEGORY_TO_TYPES[filter.category];
      if (types && types.length > 0) {
        andConditions.push({
          transaction: { transactionType: { in: types } },
        });
      }
    }

    // Virtual Transit View filter
    if (filter.transitView === 'PHYSICAL_ONLY' && transitWarehouseIds.length > 0) {
      andConditions.push({ warehouseId: { notIn: transitWarehouseIds } });
    } else if (filter.transitView === 'TRANSIT_ONLY') {
      if (transitWarehouseIds.length === 0) {
        return { where: {}, impossible: true };
      }
      andConditions.push({ warehouseId: { in: transitWarehouseIds } });
    }

    // Date range filtering
    if (filter.fromDate || filter.toDate) {
      const dateFilter: Record<string, Date> = {};
      if (filter.fromDate) {
        dateFilter.gte = normalizeFromDate(filter.fromDate);
      }
      if (filter.toDate) {
        dateFilter.lte = normalizeToDate(filter.toDate);
      }
      andConditions.push({ transactionDate: dateFilter });
    }

    // Full-text / code search
    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      andConditions.push({
        OR: [
          { transaction: { transactionNumber: { contains: q, mode: 'insensitive' } } },
          { transaction: { referenceId: { contains: q, mode: 'insensitive' } } },
          { transaction: { notes: { contains: q, mode: 'insensitive' } } },
          { inventoryItem: { inventoryCode: { contains: q, mode: 'insensitive' } } },
          { inventoryItem: { productVariant: { sku: { contains: q, mode: 'insensitive' } } } },
          {
            inventoryItem: {
              productVariant: { product: { name: { contains: q, mode: 'insensitive' } } },
            },
          },
          { batch: { batchNumber: { contains: q, mode: 'insensitive' } } },
          { warehouse: { name: { contains: q, mode: 'insensitive' } } },
          { warehouse: { warehouseCode: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    return {
      where: andConditions.length > 0 ? { AND: andConditions } : {},
      impossible: false,
    };
  }

  /**
   * Resolve linked source business document & deep link route from transaction relations.
   */
  private resolveSourceDocument(tx: any): MovementSourceDocumentDTO | null {
    if (!tx) return null;

    if (tx.transferExceptionAdjustments && tx.transferExceptionAdjustments.length > 0) {
      const exc = tx.transferExceptionAdjustments[0];
      return {
        entityType: 'TRANSFER_EXCEPTION',
        entityId: exc.id.toString(),
        documentNumber: exc.exceptionNumber,
        subDocumentNumber: exc.transfer?.transferNumber ?? null,
        status: exc.status,
        routePath: `/inventory/transfers/exceptions/${exc.id.toString()}`,
        secondaryRoutePath: exc.transferId ? `/inventory/transfers/${exc.transferId.toString()}` : null,
      };
    }

    if (tx.transferDispatches && tx.transferDispatches.length > 0) {
      const dsp = tx.transferDispatches[0];
      return {
        entityType: 'TRANSFER_DISPATCH',
        entityId: dsp.transferId.toString(),
        documentNumber: dsp.transfer?.transferNumber ?? dsp.dispatchNumber,
        subDocumentNumber: dsp.dispatchNumber,
        status: dsp.transfer?.status ?? dsp.status,
        routePath: `/inventory/transfers/${dsp.transferId.toString()}`,
      };
    }

    if (tx.transferReceipts && tx.transferReceipts.length > 0) {
      const rcv = tx.transferReceipts[0];
      return {
        entityType: 'TRANSFER_RECEIPT',
        entityId: rcv.transferId.toString(),
        documentNumber: rcv.transfer?.transferNumber ?? rcv.receiptNumber,
        subDocumentNumber: rcv.receiptNumber,
        status: rcv.transfer?.status ?? rcv.status,
        routePath: `/inventory/transfers/${rcv.transferId.toString()}`,
      };
    }

    if (tx.purchaseReceipt) {
      return {
        entityType: 'PURCHASE_RECEIPT',
        entityId: tx.purchaseReceipt.id.toString(),
        documentNumber: tx.purchaseReceipt.receiptNumber,
        status: tx.purchaseReceipt.status,
        routePath: `/purchasing/receipts/${tx.purchaseReceipt.id.toString()}`,
      };
    }

    if (tx.purchaseReturn) {
      return {
        entityType: 'PURCHASE_RETURN',
        entityId: tx.purchaseReturn.id.toString(),
        documentNumber: tx.purchaseReturn.returnNumber,
        status: tx.purchaseReturn.status,
        routePath: `/purchasing/returns`,
      };
    }

    if (tx.salesInvoice) {
      return {
        entityType: 'SALES_INVOICE',
        entityId: tx.salesInvoice.id.toString(),
        documentNumber: tx.salesInvoice.invoiceNumber,
        status: tx.salesInvoice.status,
        routePath: `/sales/invoices/${tx.salesInvoice.id.toString()}`,
      };
    }

    if (tx.salesReturn) {
      return {
        entityType: 'SALES_RETURN',
        entityId: tx.salesReturn.id.toString(),
        documentNumber: tx.salesReturn.returnNumber,
        status: tx.salesReturn.status,
        routePath: `/pos/returns`,
      };
    }

    if (tx.salesFulfillment) {
      return {
        entityType: 'SALES_FULFILLMENT',
        entityId: tx.salesFulfillment.id.toString(),
        documentNumber: tx.salesFulfillment.fulfillmentNumber,
        status: tx.salesFulfillment.status,
        routePath: `/sales/fulfillment/${tx.salesFulfillment.id.toString()}`,
      };
    }

    if (tx.shipment) {
      return {
        entityType: 'SHIPMENT',
        entityId: tx.shipment.id.toString(),
        documentNumber: tx.shipment.shipmentNumber,
        status: tx.shipment.status,
        routePath: `/fulfillment/shipments`,
      };
    }

    if (tx.inventoryCountSession) {
      return {
        entityType: 'STOCK_COUNT',
        entityId: tx.inventoryCountSession.id,
        documentNumber: tx.inventoryCountSession.sessionNumber,
        status: tx.inventoryCountSession.status,
        routePath: `/inventory/count/${tx.inventoryCountSession.id}`,
      };
    }

    if (tx.reconciliationAudit) {
      return {
        entityType: 'STOCK_RECONCILIATION',
        entityId: tx.reconciliationAudit.id.toString(),
        documentNumber: tx.reconciliationAudit.reconciliationNumber,
        status: tx.reconciliationAudit.status,
        routePath: `/stock-balance/reconciliation`,
      };
    }

    if (tx.reversedTransaction) {
      return {
        entityType: 'INVENTORY_REVERSAL',
        entityId: tx.reversedTransaction.id.toString(),
        documentNumber: tx.reversedTransaction.transactionNumber,
        status: tx.reversedTransaction.status,
        routePath: null,
      };
    }

    if (tx.referenceId) {
      return {
        entityType: 'MANUAL',
        entityId: null,
        documentNumber: tx.referenceId,
        subDocumentNumber: tx.referenceType ?? null,
        status: tx.status,
        routePath: null,
      };
    }

    return null;
  }

  private mapLedgerRowToDTO(
    r: any,
    transitIdSet: Set<string>,
    canViewCost: boolean
  ): InventoryLedgerEntryDTO {
    const p = r.inventoryItem.productVariant.product;
    const v = r.inventoryItem.productVariant;
    const itemName = v.variantName !== 'Default Variant' ? `${p.name} - ${v.variantName}` : p.name;
    const tx = r.transaction;
    const qtyVal = r.direction === 'IN' ? r.quantityIn : r.quantityOut;

    let unitCostStr: string | null = null;
    let totalCostStr: string | null = null;
    if (canViewCost && r.unitCost !== null && r.unitCost !== undefined) {
      const unitDec = new Decimal(r.unitCost.toString());
      const qtyDec = new Decimal(qtyVal.toString());
      unitCostStr = unitDec.toFixed(4);
      totalCostStr = qtyDec.times(unitDec).toFixed(4);
    }

    const isReversed = tx.status === 'REVERSED' || Boolean(tx.reversalOriginOf);
    const isTransferMovement =
      tx.transactionType === 'TRANSFER_DISPATCH' || tx.transactionType === 'TRANSFER_RECEIPT';
    const canReverse =
      tx.status === 'POSTED' &&
      !tx.reversedTransactionId &&
      !tx.reversalOriginOf &&
      !isTransferMovement &&
      tx.transactionType !== 'INVENTORY_REVERSAL';

    return {
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      transactionId: r.transactionId.toString(),
      transactionNumber: tx.transactionNumber,
      transactionType: tx.transactionType,
      transactionStatus: tx.status as InventoryTransactionStatus,
      transactionLineId: r.transactionLineId.toString(),
      inventoryItemId: r.inventoryItemId.toString(),
      inventoryCode: r.inventoryItem.inventoryCode,
      itemName,
      sku: v.sku,
      stockUomCode: r.inventoryItem.stockUom?.code ?? null,
      warehouseId: r.warehouseId.toString(),
      warehouseName: r.warehouse.name,
      warehouseCode: r.warehouse.warehouseCode,
      isVirtualTransit: transitIdSet.has(r.warehouseId.toString()),
      destinationWarehouseId: tx.destinationWarehouseId ? tx.destinationWarehouseId.toString() : null,
      destinationWarehouseName: tx.destinationWarehouse?.name ?? null,
      locationId: r.locationId ? r.locationId.toString() : null,
      locationCode: r.location ? r.location.locationCode : null,
      batchId: r.batchId ? r.batchId.toString() : null,
      batchNumber: r.batch ? r.batch.batchNumber : null,
      stockStatus: r.stockStatus,
      direction: r.direction as 'IN' | 'OUT',
      quantityIn: r.quantityIn.toString(),
      quantityOut: r.quantityOut.toString(),
      quantityBefore: r.quantityBefore.toString(),
      quantityAfter: r.quantityAfter.toString(),
      unitCost: unitCostStr,
      totalCost: totalCostStr,
      referenceType: tx.referenceType ?? null,
      referenceId: tx.referenceId ?? null,
      notes: tx.notes ?? null,
      sourceDocument: this.resolveSourceDocument(tx),
      isReversed,
      reversedTransactionId: tx.reversedTransactionId ? tx.reversedTransactionId.toString() : null,
      canReverse,
      transactionDate: r.transactionDate.toISOString(),
      createdAt: r.createdAt.toISOString(),
    };
  }

  private getLedgerIncludeRelations() {
    return {
      transaction: {
        include: {
          destinationWarehouse: { select: { id: true, name: true, warehouseCode: true } },
          reversedTransaction: { select: { id: true, transactionNumber: true, status: true } },
          reversalOriginOf: { select: { id: true, transactionNumber: true } },
          purchaseReceipt: { select: { id: true, receiptNumber: true, status: true } },
          purchaseReturn: { select: { id: true, returnNumber: true, status: true } },
          salesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
          salesReturn: { select: { id: true, returnNumber: true, status: true } },
          salesFulfillment: { select: { id: true, fulfillmentNumber: true, status: true } },
          shipment: { select: { id: true, shipmentNumber: true, status: true } },
          inventoryCountSession: { select: { id: true, sessionNumber: true, status: true } },
          reconciliationAudit: { select: { id: true, reconciliationNumber: true, status: true } },
          transferDispatches: {
            take: 1,
            include: {
              transfer: { select: { id: true, transferNumber: true, status: true } },
            },
          },
          transferReceipts: {
            take: 1,
            include: {
              transfer: { select: { id: true, transferNumber: true, status: true } },
            },
          },
          transferExceptionAdjustments: {
            take: 1,
            include: {
              transfer: { select: { id: true, transferNumber: true, status: true } },
            },
          },
        },
      },
      inventoryItem: {
        include: {
          stockUom: { select: { code: true } },
          productVariant: {
            include: { product: true },
          },
        },
      },
      warehouse: true,
      location: true,
      batch: true,
    };
  }

  /**
   * Reconstruct inventory on-hand balance for an item at a specific historical point in time.
   * Calculates sum(quantity_in) - sum(quantity_out) for all ledger entries on or before asOfTimestamp.
   */
  async reconstructHistoricalBalance(
    query: ReconstructBalanceQuery,
    actorEmployeeId?: string
  ): Promise<HistoricalBalanceReconstruction> {
    const itemIdBigInt = BigInt(query.inventoryItemId);
    const whIdBigInt = BigInt(query.warehouseId);
    const asOfDate = new Date(query.asOfTimestamp);

    // 1. Fetch item and warehouse metadata (and branch companyId for ABAC check)
    const [item, warehouse] = await Promise.all([
      prisma.inventoryItem.findUniqueOrThrow({
        where: { id: itemIdBigInt },
        include: {
          productVariant: {
            include: { product: true },
          },
        },
      }),
      prisma.warehouse.findUniqueOrThrow({
        where: { id: whIdBigInt },
        include: { branch: { select: { companyId: true } } },
      }),
    ]);

    const companyId = warehouse.branch.companyId;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;
    const [scope, transitWarehouseIds] = await Promise.all([
      this.resolveLedgerFacilityScope(companyId, actorEmpIdBigInt),
      this.resolveVirtualTransitWarehouseIds(companyId),
    ]);

    const isTransitTarget = transitWarehouseIds.some((id) => id === whIdBigInt);
    if (!scope.isAllFacilities) {
      const isWarehouseAllowed = scope.allowedWarehouseIds.some((id) => id === whIdBigInt);
      if (!isWarehouseAllowed && !isTransitTarget) {
        throw new Error('FORBIDDEN: Warehouse is outside your authorized facility scope.');
      }
      if (isTransitTarget && scope.allowedWarehouseIds.length === 0) {
        throw new Error('FORBIDDEN: No authorized warehouses for transit reconstruction.');
      }
    }

    // 2. Build where filter for historical cutoff
    const whereClause: Record<string, unknown> = {
      inventoryItemId: itemIdBigInt,
      warehouseId: whIdBigInt,
      transactionDate: { lte: asOfDate },
    };

    if (query.locationId) {
      whereClause.locationId = BigInt(query.locationId);
    }
    if (query.batchId) {
      whereClause.batchId = BigInt(query.batchId);
    }
    if (query.stockStatus) {
      whereClause.stockStatus = query.stockStatus;
    }

    // If scoped user is reconstructing Virtual Transit for an item, restrict entries to their authorized transfers
    if (!scope.isAllFacilities && isTransitTarget) {
      whereClause.transaction = {
        OR: [
          { warehouseId: { in: scope.allowedWarehouseIds } },
          { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
          {
            transferDispatches: {
              some: {
                transfer: {
                  OR: [
                    { sourceWarehouseId: { in: scope.allowedWarehouseIds } },
                    { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
                  ],
                },
              },
            },
          },
          {
            transferReceipts: {
              some: {
                transfer: {
                  OR: [
                    { sourceWarehouseId: { in: scope.allowedWarehouseIds } },
                    { destinationWarehouseId: { in: scope.allowedWarehouseIds } },
                  ],
                },
              },
            },
          },
        ],
      };
    }

    // 3. Fetch all qualifying ledger entries
    const entries = await prisma.inventoryLedgerEntry.findMany({
      where: whereClause,
      orderBy: [{ transactionDate: 'asc' }, { id: 'asc' }],
    });

    let sumIn = new Decimal(0);
    let sumOut = new Decimal(0);

    for (const entry of entries) {
      sumIn = sumIn.plus(entry.quantityIn.toString());
      sumOut = sumOut.plus(entry.quantityOut.toString());
    }

    const calculatedOnHand = sumIn.minus(sumOut);
    const latestEntry = entries.length > 0 ? entries[entries.length - 1] : null;

    return {
      inventoryItemId: query.inventoryItemId,
      inventoryCode: item.inventoryCode,
      warehouseId: query.warehouseId,
      warehouseName: warehouse.name,
      asOfTimestamp: query.asOfTimestamp,
      calculatedHistoricalOnHand: calculatedOnHand.toFixed(4),
      totalQuantityIn: sumIn.toFixed(4),
      totalQuantityOut: sumOut.toFixed(4),
      ledgerEntriesAnalyzed: entries.length,
      latestLedgerEntryId: latestEntry ? latestEntry.id.toString() : null,
    };
  }

  /**
   * Composite keyset-paginated query to retrieve chronological ledger audit records.
   */
  async getLedgerEntries(
    filter: InventoryLedgerFilter,
    actorEmployeeId?: string,
    options?: LedgerServiceOptions
  ): Promise<PaginatedLedgerResponse> {
    const canViewCost = options?.canViewCost ?? true;
    const pageSize = Math.min(Math.max(filter.pageSize || 50, 1), 100);
    const companyIdBigInt = filter.companyId ? BigInt(filter.companyId) : null;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    let scope: LedgerFacilityScope = { isAllFacilities: true, allowedWarehouseIds: [] };
    let transitWarehouseIds: bigint[] = [];

    if (companyIdBigInt) {
      [scope, transitWarehouseIds] = await Promise.all([
        this.resolveLedgerFacilityScope(companyIdBigInt, actorEmpIdBigInt),
        this.resolveVirtualTransitWarehouseIds(companyIdBigInt),
      ]);
    }

    const { where, impossible } = this.buildLedgerWhere(filter, scope, transitWarehouseIds);
    if (impossible) {
      return { data: [], nextCursor: null, totalEstimatedCount: 0 };
    }

    // Apply composite keyset cursor: (transactionDate < cursorDate) OR (transactionDate = cursorDate AND id < cursorId)
    let finalWhere: Record<string, unknown> = where;
    let legacyNumericCursor: bigint | null = null;

    if (filter.cursor) {
      const decoded = decodeLedgerCursor(filter.cursor);
      if (decoded) {
        const cursorCond = {
          OR: [
            { transactionDate: { lt: decoded.date } },
            {
              AND: [
                { transactionDate: { equals: decoded.date } },
                { id: { lt: decoded.id } },
              ],
            },
          ],
        };
        finalWhere = Object.keys(where).length > 0 ? { AND: [where, cursorCond] } : cursorCond;
      } else {
        try {
          legacyNumericCursor = BigInt(filter.cursor);
        } catch {
          legacyNumericCursor = null;
        }
      }
    }

    const queryArgs: any = {
      where: finalWhere,
      take: pageSize + 1,
      orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
      include: this.getLedgerIncludeRelations(),
    };

    if (legacyNumericCursor !== null) {
      queryArgs.cursor = { id: legacyNumericCursor };
      queryArgs.skip = 1;
    }

    const records: any[] = await prisma.inventoryLedgerEntry.findMany(queryArgs);

    let nextCursor: string | null = null;
    let dataSlice: any[] = records;

    if (records.length > pageSize) {
      dataSlice = records.slice(0, pageSize);
      const last = dataSlice[dataSlice.length - 1];
      nextCursor = encodeLedgerCursor(last.transactionDate, last.id);
    }

    const transitIdSet = new Set(transitWarehouseIds.map((id) => id.toString()));
    const data = dataSlice.map((r) => this.mapLedgerRowToDTO(r, transitIdSet, canViewCost));

    return {
      data,
      nextCursor,
      totalEstimatedCount: data.length,
    };
  }

  /**
   * Compute KPI Summary for the active scoped ledger filters + Live In-Transit SLA metrics.
   */
  async getLedgerSummary(
    filter: InventoryLedgerFilter,
    actorEmployeeId?: string,
    options?: LedgerServiceOptions
  ): Promise<InventoryLedgerSummaryDTO> {
    const canViewCost = options?.canViewCost ?? true;
    const companyIdBigInt = filter.companyId ? BigInt(filter.companyId) : null;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    let scope: LedgerFacilityScope = { isAllFacilities: true, allowedWarehouseIds: [] };
    let transitWarehouseIds: bigint[] = [];

    if (companyIdBigInt) {
      [scope, transitWarehouseIds] = await Promise.all([
        this.resolveLedgerFacilityScope(companyIdBigInt, actorEmpIdBigInt),
        this.resolveVirtualTransitWarehouseIds(companyIdBigInt),
      ]);
    }

    const { where, impossible } = this.buildLedgerWhere(filter, scope, transitWarehouseIds);

    let activeInTransitUnits = new Decimal(0);
    let activeInTransitTransfersCount = 0;
    let overdueInTransitCount = 0;
    let inTransitSlaHours = 48;

    if (companyIdBigInt) {
      const [settings, agingRows] = await Promise.all([
        prisma.inventoryTransferSetting.findUnique({
          where: { companyId: companyIdBigInt },
          select: { defaultAgingSlaHours: true },
        }),
        transferReportingService.getInTransitAgingReport({
          companyId: companyIdBigInt,
          canViewCost: false,
        }),
      ]);

      if (settings?.defaultAgingSlaHours) {
        inTransitSlaHours = settings.defaultAgingSlaHours;
      }

      const allowedSet = new Set(scope.allowedWarehouseIds.map((id) => id.toString()));
      const scopedAgingRows = scope.isAllFacilities
        ? agingRows
        : agingRows.filter(
            (row) =>
              allowedSet.has(row.sourceWarehouseId) || allowedSet.has(row.destinationWarehouseId)
          );

      activeInTransitTransfersCount = scopedAgingRows.length;
      for (const row of scopedAgingRows) {
        activeInTransitUnits = activeInTransitUnits.plus(row.outstandingQuantityInTransit);
        if (row.isOverdue) {
          overdueInTransitCount++;
        }
      }
    }

    if (impossible) {
      return {
        totalMovements: 0,
        totalInboundQuantity: '0.0000',
        totalOutboundQuantity: '0.0000',
        netQuantityDelta: '0.0000',
        transfersCount: 0,
        adjustmentsAndReversalsCount: 0,
        totalInboundValuation: canViewCost ? '0.0000' : null,
        totalOutboundValuation: canViewCost ? '0.0000' : null,
        activeInTransitUnits: activeInTransitUnits.toFixed(4),
        activeInTransitTransfersCount,
        overdueInTransitCount,
        inTransitSlaHours,
      };
    }

    const [aggregateTotals, transfersCount, adjustmentsAndReversalsCount, valuationEntries] =
      await Promise.all([
        prisma.inventoryLedgerEntry.aggregate({
          where,
          _count: { _all: true },
          _sum: { quantityIn: true, quantityOut: true },
        }),
        prisma.inventoryLedgerEntry.count({
          where: {
            AND: [
              where,
              {
                transaction: {
                  transactionType: { in: ['TRANSFER_DISPATCH', 'TRANSFER_RECEIPT', 'STATUS_TRANSFER'] },
                },
              },
            ],
          },
        }),
        prisma.inventoryLedgerEntry.count({
          where: {
            AND: [
              where,
              {
                transaction: {
                  transactionType: {
                    in: ['STOCK_ADJUSTMENT', 'STOCK_RECONCILIATION', 'INVENTORY_REVERSAL'],
                  },
                },
              },
            ],
          },
        }),
        canViewCost
          ? prisma.inventoryLedgerEntry.findMany({
              where: {
                AND: [where, { unitCost: { not: null } }],
              },
              select: {
                direction: true,
                quantityIn: true,
                quantityOut: true,
                unitCost: true,
              },
            })
          : Promise.resolve([]),
      ]);

    const sumIn = new Decimal(aggregateTotals._sum.quantityIn?.toString() ?? '0');
    const sumOut = new Decimal(aggregateTotals._sum.quantityOut?.toString() ?? '0');
    const netDelta = sumIn.minus(sumOut);

    let inboundVal: Decimal | null = canViewCost ? new Decimal(0) : null;
    let outboundVal: Decimal | null = canViewCost ? new Decimal(0) : null;

    if (canViewCost && inboundVal && outboundVal) {
      for (const ve of valuationEntries) {
        if (!ve.unitCost) continue;
        const unitCost = new Decimal(ve.unitCost.toString());
        if (ve.direction === 'IN') {
          inboundVal = inboundVal.plus(new Decimal(ve.quantityIn.toString()).times(unitCost));
        } else {
          outboundVal = outboundVal.plus(new Decimal(ve.quantityOut.toString()).times(unitCost));
        }
      }
    }

    return {
      totalMovements: aggregateTotals._count._all,
      totalInboundQuantity: sumIn.toFixed(4),
      totalOutboundQuantity: sumOut.toFixed(4),
      netQuantityDelta: netDelta.toFixed(4),
      transfersCount,
      adjustmentsAndReversalsCount,
      totalInboundValuation: inboundVal ? inboundVal.toFixed(4) : null,
      totalOutboundValuation: outboundVal ? outboundVal.toFixed(4) : null,
      activeInTransitUnits: activeInTransitUnits.toFixed(4),
      activeInTransitTransfersCount,
      overdueInTransitCount,
      inTransitSlaHours,
    };
  }

  /**
   * Retrieve rich single-movement audit drawer detail including serial numbers,
   * actors, sibling/paired legs, transfer logistics/exceptions, and reversal status.
   */
  async getLedgerEntryDetail(
    entryId: string,
    companyId: string,
    actorEmployeeId?: string,
    options?: LedgerServiceOptions
  ): Promise<InventoryLedgerEntryDetailDTO> {
    const canViewCost = options?.canViewCost ?? true;
    const entryIdBigInt = BigInt(entryId);
    const companyIdBigInt = BigInt(companyId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const [scope, transitWarehouseIds] = await Promise.all([
      this.resolveLedgerFacilityScope(companyIdBigInt, actorEmpIdBigInt),
      this.resolveVirtualTransitWarehouseIds(companyIdBigInt),
    ]);

    const record: any = await prisma.inventoryLedgerEntry.findFirst({
      where: {
        id: entryIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        transaction: {
          include: {
            destinationWarehouse: { select: { id: true, name: true, warehouseCode: true } },
            createdByEmployee: { select: { firstName: true, lastName: true, employeeNumber: true } },
            submittedByEmployee: { select: { firstName: true, lastName: true, employeeNumber: true } },
            approvedByEmployee: { select: { firstName: true, lastName: true, employeeNumber: true } },
            postedByEmployee: { select: { firstName: true, lastName: true, employeeNumber: true } },
            reversedTransaction: {
              select: { id: true, transactionNumber: true, transactionType: true, status: true },
            },
            reversalOriginOf: {
              select: { id: true, transactionNumber: true, postedAt: true },
            },
            purchaseReceipt: { select: { id: true, receiptNumber: true, status: true } },
            purchaseReturn: { select: { id: true, returnNumber: true, status: true } },
            salesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
            salesReturn: { select: { id: true, returnNumber: true, status: true } },
            salesFulfillment: { select: { id: true, fulfillmentNumber: true, status: true } },
            shipment: { select: { id: true, shipmentNumber: true, status: true } },
            inventoryCountSession: { select: { id: true, sessionNumber: true, status: true } },
            reconciliationAudit: { select: { id: true, reconciliationNumber: true, status: true } },
            transferDispatches: {
              take: 1,
              include: {
                transfer: {
                  include: {
                    sourceWarehouse: { select: { id: true, name: true } },
                    destinationWarehouse: { select: { id: true, name: true } },
                  },
                },
              },
            },
            transferReceipts: {
              take: 1,
              include: {
                dispatch: {
                  select: {
                    dispatchNumber: true,
                    carrierName: true,
                    driverName: true,
                    vehiclePlateNumber: true,
                    trackingNumber: true,
                  },
                },
                transfer: {
                  include: {
                    sourceWarehouse: { select: { id: true, name: true } },
                    destinationWarehouse: { select: { id: true, name: true } },
                  },
                },
              },
            },
            transferExceptionAdjustments: {
              take: 1,
              include: {
                transfer: {
                  include: {
                    sourceWarehouse: { select: { id: true, name: true } },
                    destinationWarehouse: { select: { id: true, name: true } },
                  },
                },
              },
            },
            ledgerEntries: {
              orderBy: { id: 'asc' },
              include: {
                warehouse: { select: { id: true, name: true, warehouseCode: true } },
                location: { select: { locationCode: true } },
                batch: { select: { batchNumber: true } },
              },
            },
          },
        },
        transactionLine: {
          include: {
            serials: {
              include: {
                serialNumber: {
                  select: { id: true, serialNumber: true, status: true },
                },
              },
            },
          },
        },
        inventoryItem: {
          include: {
            stockUom: { select: { code: true } },
            productVariant: { include: { product: true } },
          },
        },
        warehouse: true,
        location: true,
        batch: true,
      },
    });

    if (!record) {
      throw new Error(`Ledger entry #${entryId} not found.`);
    }

    // Enforce ABAC scope with scoped Virtual Transit visibility
    if (!scope.isAllFacilities) {
      const allowedSet = new Set(scope.allowedWarehouseIds.map((id) => id.toString()));
      const transitSet = new Set(transitWarehouseIds.map((id) => id.toString()));
      const whStr = record.warehouseId.toString();

      let permitted = allowedSet.has(whStr);
      if (!permitted && transitSet.has(whStr)) {
        const tx = record.transaction;
        const relatedWhIds = [
          tx.warehouseId?.toString(),
          tx.destinationWarehouseId?.toString(),
          tx.transferDispatches?.[0]?.transfer?.sourceWarehouseId?.toString(),
          tx.transferDispatches?.[0]?.transfer?.destinationWarehouseId?.toString(),
          tx.transferReceipts?.[0]?.transfer?.sourceWarehouseId?.toString(),
          tx.transferReceipts?.[0]?.transfer?.destinationWarehouseId?.toString(),
          tx.transferExceptionAdjustments?.[0]?.transfer?.sourceWarehouseId?.toString(),
          tx.transferExceptionAdjustments?.[0]?.transfer?.destinationWarehouseId?.toString(),
        ].filter(Boolean) as string[];

        permitted = relatedWhIds.some((id) => allowedSet.has(id));
      }

      if (!permitted) {
        throw new Error('FORBIDDEN: Ledger entry is outside your authorized warehouse scope.');
      }
    }

    const transitIdSet = new Set(transitWarehouseIds.map((id) => id.toString()));
    const baseDto = this.mapLedgerRowToDTO(record, transitIdSet, canViewCost);
    const tx = record.transaction;

    // Build transfer context if applicable
    let transferContext: InventoryLedgerEntryDetailDTO['transferContext'] = null;
    const dsp = tx.transferDispatches?.[0];
    const rcv = tx.transferReceipts?.[0];
    const exc = tx.transferExceptionAdjustments?.[0];

    if (dsp?.transfer) {
      transferContext = {
        transferId: dsp.transfer.id.toString(),
        transferNumber: dsp.transfer.transferNumber,
        transferStatus: dsp.transfer.status,
        sourceWarehouseName: dsp.transfer.sourceWarehouse.name,
        destinationWarehouseName: dsp.transfer.destinationWarehouse.name,
        dispatchNumber: dsp.dispatchNumber,
        carrierName: dsp.carrierName ?? null,
        driverName: dsp.driverName ?? null,
        vehicleNumber: dsp.vehiclePlateNumber ?? null,
        trackingNumber: dsp.trackingNumber ?? null,
        receiptNumber: null,
        exceptionId: null,
        exceptionNumber: null,
        exceptionCategory: null,
        exceptionStatus: null,
      };
    } else if (rcv?.transfer) {
      transferContext = {
        transferId: rcv.transfer.id.toString(),
        transferNumber: rcv.transfer.transferNumber,
        transferStatus: rcv.transfer.status,
        sourceWarehouseName: rcv.transfer.sourceWarehouse.name,
        destinationWarehouseName: rcv.transfer.destinationWarehouse.name,
        dispatchNumber: rcv.dispatch?.dispatchNumber ?? null,
        carrierName: rcv.dispatch?.carrierName ?? null,
        driverName: rcv.dispatch?.driverName ?? null,
        vehicleNumber: rcv.dispatch?.vehiclePlateNumber ?? null,
        trackingNumber: rcv.dispatch?.trackingNumber ?? null,
        receiptNumber: rcv.receiptNumber,
        exceptionId: null,
        exceptionNumber: null,
        exceptionCategory: null,
        exceptionStatus: null,
      };
    } else if (exc?.transfer) {
      transferContext = {
        transferId: exc.transfer.id.toString(),
        transferNumber: exc.transfer.transferNumber,
        transferStatus: exc.transfer.status,
        sourceWarehouseName: exc.transfer.sourceWarehouse.name,
        destinationWarehouseName: exc.transfer.destinationWarehouse.name,
        dispatchNumber: null,
        carrierName: null,
        driverName: null,
        vehicleNumber: null,
        trackingNumber: null,
        receiptNumber: null,
        exceptionId: exc.id.toString(),
        exceptionNumber: exc.exceptionNumber,
        exceptionCategory: exc.category,
        exceptionStatus: exc.status,
      };
    }

    // Determine reversal block reason if cannot reverse
    let reversalBlockedReason: string | null = null;
    if (tx.transactionType === 'TRANSFER_DISPATCH' || tx.transactionType === 'TRANSFER_RECEIPT') {
      reversalBlockedReason =
        'Posted transfer dispatches and receipts cannot be reversed directly (011 FR-029). Use formal receiving or transfer exception reconciliation.';
    } else if (tx.transactionType === 'INVENTORY_REVERSAL' || tx.reversedTransactionId) {
      reversalBlockedReason = 'Reversal documents cannot be reversed again.';
    } else if (tx.status === 'REVERSED' || tx.reversalOriginOf) {
      reversalBlockedReason = `Already reversed by ${tx.reversalOriginOf?.transactionNumber ?? 'a compensatory reversal'}.`;
    } else if (tx.status !== 'POSTED') {
      reversalBlockedReason = `Only POSTED transactions can be reversed (current status: ${tx.status}).`;
    }

    return {
      ...baseDto,
      batchExpiryDate: record.batch?.expiryDate ? record.batch.expiryDate.toISOString() : null,
      locationName: record.location?.name ?? null,
      lineNotes: record.transactionLine?.notes ?? null,
      serialNumbers: (record.transactionLine?.serials ?? []).map((s: any) => ({
        id: s.serialNumber.id.toString(),
        serialNumber: s.serialNumber.serialNumber,
        status: s.serialNumber.status,
      })),
      actors: {
        createdBy: formatEmployeeName(tx.createdByEmployee),
        submittedBy: formatEmployeeName(tx.submittedByEmployee),
        approvedBy: formatEmployeeName(tx.approvedByEmployee),
        postedBy: formatEmployeeName(tx.postedByEmployee),
      },
      postedAt: tx.postedAt ? tx.postedAt.toISOString() : null,
      idempotencyKey: tx.idempotencyKey ?? null,
      reversedTransaction: tx.reversedTransaction
        ? {
            id: tx.reversedTransaction.id.toString(),
            transactionNumber: tx.reversedTransaction.transactionNumber,
            transactionType: tx.reversedTransaction.transactionType,
          }
        : null,
      reversedByTransaction: tx.reversalOriginOf
        ? {
            id: tx.reversalOriginOf.id.toString(),
            transactionNumber: tx.reversalOriginOf.transactionNumber,
            postedAt: tx.reversalOriginOf.postedAt
              ? tx.reversalOriginOf.postedAt.toISOString()
              : null,
          }
        : null,
      siblingEntries: (tx.ledgerEntries ?? []).map((se: any) => ({
        id: se.id.toString(),
        warehouseId: se.warehouseId.toString(),
        warehouseName: se.warehouse.name,
        warehouseCode: se.warehouse.warehouseCode,
        isVirtualTransit: transitIdSet.has(se.warehouseId.toString()),
        direction: se.direction as 'IN' | 'OUT',
        stockStatus: se.stockStatus,
        quantityIn: se.quantityIn.toString(),
        quantityOut: se.quantityOut.toString(),
        quantityBefore: se.quantityBefore.toString(),
        quantityAfter: se.quantityAfter.toString(),
        locationCode: se.location?.locationCode ?? null,
        batchNumber: se.batch?.batchNumber ?? null,
      })),
      transferContext,
      reversalBlockedReason,
    };
  }

  /**
   * Export filtered & facility-scoped ledger entries to UTF-8 BOM CSV.
   * Strictly omits Unit Cost & Total Cost columns when canViewCost is false.
   */
  async exportLedgerCsv(
    filter: InventoryLedgerFilter,
    actorEmployeeId?: string,
    options?: LedgerServiceOptions
  ): Promise<LedgerCsvExportResponse> {
    const canViewCost = options?.canViewCost ?? true;
    const companyIdBigInt = filter.companyId ? BigInt(filter.companyId) : null;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    let scope: LedgerFacilityScope = { isAllFacilities: true, allowedWarehouseIds: [] };
    let transitWarehouseIds: bigint[] = [];

    if (companyIdBigInt) {
      [scope, transitWarehouseIds] = await Promise.all([
        this.resolveLedgerFacilityScope(companyIdBigInt, actorEmpIdBigInt),
        this.resolveVirtualTransitWarehouseIds(companyIdBigInt),
      ]);
    }

    const { where, impossible } = this.buildLedgerWhere(filter, scope, transitWarehouseIds);
    const records: any[] = impossible
      ? []
      : await prisma.inventoryLedgerEntry.findMany({
          where,
          take: 10000,
          orderBy: [{ transactionDate: 'desc' }, { id: 'desc' }],
          include: this.getLedgerIncludeRelations(),
        });

    const transitIdSet = new Set(transitWarehouseIds.map((id) => id.toString()));
    const dtos = records.map((r) => this.mapLedgerRowToDTO(r, transitIdSet, canViewCost));

    const headers = [
      'Entry ID',
      'Timestamp',
      'Transaction Number',
      'Transaction Type',
      'Status',
      'Inventory Code',
      'SKU',
      'Item Name',
      'UOM',
      'Warehouse Code',
      'Warehouse Name',
      'Virtual Transit',
      'Location Code',
      'Batch Number',
      'Stock Status',
      'Direction',
      'Quantity In',
      'Quantity Out',
      'Balance Before',
      'Balance After',
      ...(canViewCost ? ['Unit Cost', 'Total Cost'] : []),
      'Reference Document',
      'Notes',
    ];

    const rows = dtos.map((e) => {
      const refDoc = e.sourceDocument
        ? e.sourceDocument.subDocumentNumber
          ? `${e.sourceDocument.documentNumber} (${e.sourceDocument.subDocumentNumber})`
          : e.sourceDocument.documentNumber
        : e.referenceId ?? '';

      return [
        escapeCsvCell(e.id),
        escapeCsvCell(e.transactionDate),
        escapeCsvCell(e.transactionNumber),
        escapeCsvCell(e.transactionType),
        escapeCsvCell(e.transactionStatus),
        escapeCsvCell(e.inventoryCode),
        escapeCsvCell(e.sku),
        escapeCsvCell(e.itemName),
        escapeCsvCell(e.stockUomCode ?? ''),
        escapeCsvCell(e.warehouseCode),
        escapeCsvCell(e.warehouseName),
        escapeCsvCell(e.isVirtualTransit ? 'YES' : 'NO'),
        escapeCsvCell(e.locationCode ?? ''),
        escapeCsvCell(e.batchNumber ?? ''),
        escapeCsvCell(e.stockStatus),
        escapeCsvCell(e.direction),
        escapeCsvCell(e.quantityIn),
        escapeCsvCell(e.quantityOut),
        escapeCsvCell(e.quantityBefore),
        escapeCsvCell(e.quantityAfter),
        ...(canViewCost ? [escapeCsvCell(e.unitCost ?? ''), escapeCsvCell(e.totalCost ?? '')] : []),
        escapeCsvCell(refDoc),
        escapeCsvCell(e.notes ?? ''),
      ].join(',');
    });

    const csvContent = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
    const dateStamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `stock-ledger-movements-${dateStamp}.csv`,
      csvContent,
      rowCount: dtos.length,
    };
  }
}

export const inventoryLedgerService = new InventoryLedgerService();

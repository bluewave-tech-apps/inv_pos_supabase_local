/**
 * Stock Balances, Facility Scoping & KPI Analytics Service
 * Feature: 007-stock-balance-engine (US10 / T066, US11 / T070)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import { resolveAuthorizedWarehouseScope } from '@/modules/rbac/services/operation-authorizer.server';
import {
  ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
  STRICTLY_ACTIVE_WAREHOUSE_WHERE,
} from '@/modules/warehouse/utils/warehouse-filters';
import type {
  StockBalanceFilter,
  StockBalanceDTO,
  StockBalanceDimensionsDTO,
  StockKPISummary,
  PaginatedStockBalancesResponse,
  StockStatus,
  StockLevelFilter,
} from '../types/stock-balance.types';

export interface EmployeeFacilityScope {
  isAllFacilities: boolean;
  allowedWarehouseIds: bigint[];
}

interface ReorderPolicyRecord {
  inventoryItemId: bigint;
  warehouseId: bigint | null;
  minStock: Decimal.Value;
  safetyStock: Decimal.Value;
  reorderPoint: Decimal.Value;
  maxStock: Decimal.Value;
  planningMethod: string;
}

interface StockHealthEvaluation {
  isOutOfStock: boolean;
  isLowStock: boolean;
  reorderPoint: string | null;
  minStock: string | null;
  maxStock: string | null;
}

export class StockBalancesService {
  /**
   * Resolve an employee's authorized facility scope (US10 / T066)
   * Uses RBAC role assignments and overrides when configured; falls back to primaryBranch for legacy employees.
   */
  async resolveEmployeeFacilityScope(
    companyId: bigint,
    employeeId?: bigint | null
  ): Promise<EmployeeFacilityScope> {
    if (!employeeId) {
      return { isAllFacilities: true, allowedWarehouseIds: [] };
    }

    const [activeRoleCount, activeOverrideCount] = await Promise.all([
      prisma.employeeRoleAssignment.count({
        where: { employeeId, status: 'ACTIVE' },
      }),
      prisma.userPermissionOverride.count({
        where: { employeeId, status: 'ACTIVE' },
      }),
    ]);

    if (activeRoleCount > 0 || activeOverrideCount > 0) {
      const rbacScope = await resolveAuthorizedWarehouseScope({
        requiredPermission: 'inventory.stock.view',
        employeeId: employeeId.toString(),
        throwOnDenied: false,
      });

      if (rbacScope.isUnrestricted) {
        if (
          rbacScope.deniedBranchIds.length === 0 &&
          rbacScope.deniedWarehouseIds.length === 0
        ) {
          return { isAllFacilities: true, allowedWarehouseIds: [] };
        }

        const unrestrictedWarehouses = await prisma.warehouse.findMany({
          where: {
            branch: { companyId },
            ...(rbacScope.deniedBranchIds.length > 0
              ? { branchId: { notIn: rbacScope.deniedBranchIds } }
              : {}),
            ...(rbacScope.deniedWarehouseIds.length > 0
              ? { id: { notIn: rbacScope.deniedWarehouseIds } }
              : {}),
          },
          select: { id: true },
        });
        return {
          isAllFacilities: false,
          allowedWarehouseIds: unrestrictedWarehouses.map((w) => w.id),
        };
      }

      if (rbacScope.allowed) {
        const orClauses: Record<string, unknown>[] = [];
        if (rbacScope.allowedBranchIds.length > 0) {
          orClauses.push({ branchId: { in: rbacScope.allowedBranchIds } });
        }
        if (rbacScope.allowedWarehouseIds.length > 0) {
          orClauses.push({ id: { in: rbacScope.allowedWarehouseIds } });
        }

        if (orClauses.length === 0) {
          return { isAllFacilities: false, allowedWarehouseIds: [] };
        }

        const scopedWarehouses = await prisma.warehouse.findMany({
          where: {
            branch: { companyId },
            OR: orClauses,
            ...(rbacScope.deniedBranchIds.length > 0
              ? { branchId: { notIn: rbacScope.deniedBranchIds } }
              : {}),
            ...(rbacScope.deniedWarehouseIds.length > 0
              ? { id: { notIn: rbacScope.deniedWarehouseIds } }
              : {}),
          },
          select: { id: true },
        });
        return {
          isAllFacilities: false,
          allowedWarehouseIds: scopedWarehouses.map((w) => w.id),
        };
      }

      return { isAllFacilities: false, allowedWarehouseIds: [] };
    }

    // Legacy fallback when an employee record has no RBAC assignments or overrides
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        primaryBranch: {
          include: {
            warehouses: {
              select: { id: true },
            },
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
   * Query multi-dimensional stock balances with facility scoping, search, reorder evaluation, and pagination (US11 / T070)
   */
  async getStockBalances(
    filter: StockBalanceFilter,
    actorEmployeeId?: string
  ): Promise<PaginatedStockBalancesResponse> {
    return this.queryStockBalancesInternal(filter, actorEmployeeId, 200);
  }

  private async queryStockBalancesInternal(
    filter: StockBalanceFilter,
    actorEmployeeId?: string,
    maxPageSize = 200
  ): Promise<PaginatedStockBalancesResponse> {
    const page = Math.max(filter.page || 1, 1);
    const pageSize = Math.min(Math.max(filter.pageSize || 50, 1), maxPageSize);
    const skip = (page - 1) * pageSize;

    const companyIdBigInt = filter.companyId ? BigInt(filter.companyId) : undefined;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    let scope: EmployeeFacilityScope = { isAllFacilities: true, allowedWarehouseIds: [] };
    if (companyIdBigInt) {
      scope = await this.resolveEmployeeFacilityScope(companyIdBigInt, actorEmpIdBigInt);
    }

    const andConditions: Record<string, unknown>[] = [];
    if (companyIdBigInt) {
      andConditions.push({ companyId: companyIdBigInt });
    }

    // Apply facility scoping
    if (!scope.isAllFacilities) {
      if (scope.allowedWarehouseIds.length === 0) {
        return {
          data: [],
          pagination: { page, pageSize, totalRecords: 0, totalPages: 0 },
          kpi: this.getZeroKPISummary(),
        };
      }
      if (filter.warehouseId) {
        const whIdBigInt = BigInt(filter.warehouseId);
        if (!scope.allowedWarehouseIds.includes(whIdBigInt)) {
          return {
            data: [],
            pagination: { page, pageSize, totalRecords: 0, totalPages: 0 },
            kpi: this.getZeroKPISummary(),
          };
        }
        andConditions.push({ warehouseId: whIdBigInt });
      } else {
        andConditions.push({ warehouseId: { in: scope.allowedWarehouseIds } });
      }
    } else if (filter.warehouseId) {
      andConditions.push({ warehouseId: BigInt(filter.warehouseId) });
    }

    // Warehouse lifecycle filter: strictly ACTIVE unless includeInactiveWarehouses is explicitly enabled
    andConditions.push({
      warehouse: filter.includeInactiveWarehouses
        ? ACTIVE_NON_DELETED_WAREHOUSE_WHERE
        : STRICTLY_ACTIVE_WAREHOUSE_WHERE,
    });

    if (filter.branchId) {
      andConditions.push({ warehouse: { branchId: BigInt(filter.branchId) } });
    }
    if (filter.locationId) {
      andConditions.push({ locationId: BigInt(filter.locationId) });
    }
    if (filter.categoryId) {
      andConditions.push({
        inventoryItem: {
          productVariant: {
            product: {
              categoryId: BigInt(filter.categoryId),
            },
          },
        },
      });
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

    // Hide settled zero-quantity IN_TRANSIT ghost rows (e.g., cleared after full receipt)
    andConditions.push({
      NOT: {
        AND: [
          { stockStatus: 'IN_TRANSIT' },
          { quantityOnHand: { lte: 0 } },
        ],
      },
    });

    const effectiveStockLevel: StockLevelFilter =
      filter.stockLevel && filter.stockLevel !== 'ALL'
        ? filter.stockLevel
        : filter.outOfStockOnly
          ? 'OUT_OF_STOCK'
          : filter.lowStockOnly
            ? 'LOW_STOCK'
            : 'ALL';

    if (effectiveStockLevel === 'OUT_OF_STOCK') {
      andConditions.push({ quantityOnHand: { lte: 0 } });
    } else if (effectiveStockLevel === 'IN_STOCK' || effectiveStockLevel === 'LOW_STOCK') {
      andConditions.push({ quantityOnHand: { gt: 0 } });
    }

    if (filter.search?.trim()) {
      const q = filter.search.trim();
      andConditions.push({
        OR: [
          { inventoryItem: { inventoryCode: { contains: q, mode: 'insensitive' } } },
          { inventoryItem: { productVariant: { sku: { contains: q, mode: 'insensitive' } } } },
          { inventoryItem: { productVariant: { variantName: { contains: q, mode: 'insensitive' } } } },
          { inventoryItem: { productVariant: { product: { name: { contains: q, mode: 'insensitive' } } } } },
          { warehouse: { name: { contains: q, mode: 'insensitive' } } },
          { warehouse: { warehouseCode: { contains: q, mode: 'insensitive' } } },
          { location: { locationCode: { contains: q, mode: 'insensitive' } } },
          { batch: { batchNumber: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};
    const sortBy = filter.sortBy ?? 'updatedAt';
    const sortOrder = filter.sortOrder ?? 'desc';
    const orderBy = this.buildOrderBy(sortBy, sortOrder);

    const include = {
      inventoryItem: {
        include: {
          stockUom: true,
          productVariant: {
            include: {
              product: {
                include: {
                  category: { select: { name: true } },
                },
              },
            },
          },
        },
      },
      warehouse: {
        include: {
          branch: { select: { id: true, name: true } },
          warehouseStatus: { select: { code: true } },
        },
      },
      location: true,
      batch: true,
    } as const;

    // Low-stock and computed "available" sorting require full set evaluation before pagination slicing
    if (effectiveStockLevel === 'LOW_STOCK' || sortBy === 'available') {
      const allMatching = await prisma.stockBalance.findMany({
        where,
        include,
        orderBy,
      });

      const policyMap = await this.loadReorderPolicyMap(
        companyIdBigInt,
        allMatching.map((b) => b.inventoryItemId)
      );

      let mapped = allMatching.map((b) => this.mapBalanceToDTO(b, policyMap));
      if (effectiveStockLevel === 'LOW_STOCK') {
        mapped = mapped.filter((row) => row.isLowStock);
      }

      if (sortBy === 'available') {
        const dir = sortOrder === 'asc' ? 1 : -1;
        mapped.sort(
          (a, b) =>
            new Decimal(a.quantityAvailable).comparedTo(new Decimal(b.quantityAvailable)) * dir
        );
      }

      const totalRecords = mapped.length;
      const pagedData = mapped.slice(skip, skip + pageSize);
      const kpi = this.computeKPIFromDTOs(mapped);

      return {
        data: pagedData,
        pagination: {
          page,
          pageSize,
          totalRecords,
          totalPages: Math.ceil(totalRecords / pageSize),
        },
        kpi,
      };
    }

    const [balances, totalRecords, kpi] = await Promise.all([
      prisma.stockBalance.findMany({
        where,
        include,
        orderBy,
        skip,
        take: pageSize,
      }),
      prisma.stockBalance.count({ where }),
      this.computeKPIForWhere(where, companyIdBigInt),
    ]);

    const policyMap = await this.loadReorderPolicyMap(
      companyIdBigInt,
      balances.map((b) => b.inventoryItemId)
    );

    const data = balances.map((b) => this.mapBalanceToDTO(b, policyMap));

    return {
      data,
      pagination: {
        page,
        pageSize,
        totalRecords,
        totalPages: Math.ceil(totalRecords / pageSize),
      },
      kpi,
    };
  }

  /**
   * Retrieve granular bin location, batch, serial, and reorder policy details for an item-warehouse pair
   */
  async getStockBalanceDimensions(
    companyId: string,
    inventoryItemId: string,
    warehouseId: string,
    actorEmployeeId?: string
  ): Promise<StockBalanceDimensionsDTO> {
    const companyIdBigInt = BigInt(companyId);
    const itemIdBigInt = BigInt(inventoryItemId);
    const warehouseIdBigInt = BigInt(warehouseId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const scope = await this.resolveEmployeeFacilityScope(companyIdBigInt, actorEmpIdBigInt);
    if (!scope.isAllFacilities && !scope.allowedWarehouseIds.includes(warehouseIdBigInt)) {
      return { locations: [], batches: [], serials: [], reorderPolicy: null };
    }

    const [rows, serialRows, policyMap] = await Promise.all([
      prisma.stockBalance.findMany({
        where: {
          companyId: companyIdBigInt,
          inventoryItemId: itemIdBigInt,
          warehouseId: warehouseIdBigInt,
        },
        include: {
          location: { select: { id: true, locationCode: true, name: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.inventorySerialNumber.findMany({
        where: {
          companyId: companyIdBigInt,
          inventoryItemId: itemIdBigInt,
        },
        include: {
          transactionLines: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            include: {
              transactionLine: {
                select: {
                  warehouseId: true,
                  location: { select: { locationCode: true } },
                },
              },
            },
          },
        },
        orderBy: { registeredAt: 'desc' },
        take: 100,
      }),
      this.loadReorderPolicyMap(companyIdBigInt, [itemIdBigInt]),
    ]);

    const locationBuckets = new Map<
      string,
      {
        locationId: string;
        locationCode: string;
        locationName: string | null;
        onHand: Decimal;
        reserved: Decimal;
      }
    >();

    const batchBuckets = new Map<
      string,
      {
        batchId: string;
        batchNumber: string;
        expiryDate: string | null;
        stockStatus: StockStatus;
        onHand: Decimal;
      }
    >();

    for (const row of rows) {
      const onHand = new Decimal(row.quantityOnHand.toString());
      const reserved = new Decimal(row.quantityReserved.toString());

      if (row.location) {
        const locKey = row.location.id.toString();
        const existing = locationBuckets.get(locKey);
        if (existing) {
          existing.onHand = existing.onHand.plus(onHand);
          existing.reserved = existing.reserved.plus(reserved);
        } else {
          locationBuckets.set(locKey, {
            locationId: locKey,
            locationCode: row.location.locationCode,
            locationName: row.location.name,
            onHand,
            reserved,
          });
        }
      }

      if (row.batch) {
        const batchKey = `${row.batch.id.toString()}:${row.stockStatus}`;
        const existingBatch = batchBuckets.get(batchKey);
        if (existingBatch) {
          existingBatch.onHand = existingBatch.onHand.plus(onHand);
        } else {
          batchBuckets.set(batchKey, {
            batchId: row.batch.id.toString(),
            batchNumber: row.batch.batchNumber,
            expiryDate: row.batch.expiryDate ? row.batch.expiryDate.toISOString() : null,
            stockStatus: row.stockStatus as StockStatus,
            onHand,
          });
        }
      }
    }

    const locations = Array.from(locationBuckets.values()).map((loc) => ({
      locationId: loc.locationId,
      locationCode: loc.locationCode,
      locationName: loc.locationName,
      quantityOnHand: loc.onHand.toFixed(4),
      quantityReserved: loc.reserved.toFixed(4),
      quantityAvailable: Decimal.max(0, loc.onHand.minus(loc.reserved)).toFixed(4),
    }));

    const batches = Array.from(batchBuckets.values()).map((b) => ({
      batchId: b.batchId,
      batchNumber: b.batchNumber,
      expiryDate: b.expiryDate,
      stockStatus: b.stockStatus,
      quantityOnHand: b.onHand.toFixed(4),
    }));

    const serials = serialRows
      .filter((s) => {
        const latestLine = s.transactionLines[0]?.transactionLine;
        return !latestLine || latestLine.warehouseId === warehouseIdBigInt;
      })
      .map((s) => ({
        id: s.id.toString(),
        serialNumber: s.serialNumber,
        status: s.status,
        locationCode: s.transactionLines[0]?.transactionLine.location?.locationCode ?? null,
      }));

    const policy = this.resolvePolicy(policyMap, itemIdBigInt, warehouseIdBigInt);

    return {
      locations,
      batches,
      serials,
      reorderPolicy: policy
        ? {
            minStock: new Decimal(policy.minStock.toString()).toFixed(4),
            safetyStock: new Decimal(policy.safetyStock.toString()).toFixed(4),
            reorderPoint: new Decimal(policy.reorderPoint.toString()).toFixed(4),
            maxStock: new Decimal(policy.maxStock.toString()).toFixed(4),
            planningMethod: policy.planningMethod,
          }
        : null,
    };
  }

  /**
   * Check real-time available stock for an inventory item inside a specific warehouse (and optional bin location).
   * Supports both reservation mode (warehouse-wide AVAILABLE allocation) and dispatch mode (exact location or unbinned).
   */
  async getStockAvailability(params: {
    companyId: string;
    inventoryItemId: string;
    warehouseId: string;
    locationId?: string;
    mode?: 'RESERVATION' | 'DISPATCH';
    actorEmployeeId?: string;
  }): Promise<{
    inventoryItemId: string;
    warehouseId: string;
    locationId: string | null;
    uomCode: string;
    isTransitWarehouse: boolean;
    quantityOnHand: string;
    quantityReserved: string;
    quantityAvailable: string;
    binnedAvailable: string;
    nonAvailableBreakdown: string[];
  }> {
    const companyIdBigInt = BigInt(params.companyId);
    const itemIdBigInt = BigInt(params.inventoryItemId);
    const warehouseIdBigInt = BigInt(params.warehouseId);
    const locationIdBigInt = params.locationId ? BigInt(params.locationId) : null;
    const mode = params.mode ?? 'RESERVATION';
    const actorEmpIdBigInt = params.actorEmployeeId ? BigInt(params.actorEmployeeId) : null;

    const scope = await this.resolveEmployeeFacilityScope(companyIdBigInt, actorEmpIdBigInt);
    if (!scope.isAllFacilities && !scope.allowedWarehouseIds.includes(warehouseIdBigInt)) {
      return {
        inventoryItemId: params.inventoryItemId,
        warehouseId: params.warehouseId,
        locationId: params.locationId ?? null,
        uomCode: '',
        isTransitWarehouse: false,
        quantityOnHand: '0.0000',
        quantityReserved: '0.0000',
        quantityAvailable: '0.0000',
        binnedAvailable: '0.0000',
        nonAvailableBreakdown: ['Warehouse outside authorized facility scope'],
      };
    }

    const [warehouseInfo, itemInfo, rows] = await Promise.all([
      prisma.warehouse.findUnique({
        where: { id: warehouseIdBigInt },
        select: {
          warehouseCode: true,
          transitWarehouseSettings: { select: { id: true }, take: 1 },
        },
      }),
      prisma.inventoryItem.findUnique({
        where: { id: itemIdBigInt },
        select: { stockUom: { select: { code: true } } },
      }),
      prisma.stockBalance.findMany({
        where: {
          companyId: companyIdBigInt,
          inventoryItemId: itemIdBigInt,
          warehouseId: warehouseIdBigInt,
        },
        select: {
          locationId: true,
          batchId: true,
          stockStatus: true,
          quantityOnHand: true,
          quantityReserved: true,
        },
      }),
    ]);

    const isTransitWarehouse = Boolean(
      warehouseInfo &&
        (warehouseInfo.warehouseCode === 'WH-TRANSIT-VIRTUAL' ||
          warehouseInfo.transitWarehouseSettings.length > 0)
    );

    let onHand = new Decimal(0);
    let reserved = new Decimal(0);
    let available = new Decimal(0);
    let binnedAvailable = new Decimal(0);
    let quarantined = new Decimal(0);
    let damaged = new Decimal(0);
    let blocked = new Decimal(0);
    let expired = new Decimal(0);
    let inTransit = new Decimal(0);

    for (const r of rows) {
      const rOnHand = new Decimal(r.quantityOnHand.toString());
      const rReserved = new Decimal(r.quantityReserved.toString());
      const rAvail = Decimal.max(0, rOnHand.minus(rReserved));

      if (r.stockStatus === 'AVAILABLE') {
        const matchesLocation =
          mode === 'DISPATCH'
            ? locationIdBigInt !== null
              ? r.locationId === locationIdBigInt && r.batchId === null
              : r.locationId === null && r.batchId === null
            : locationIdBigInt !== null
              ? r.locationId === locationIdBigInt
              : true;

        if (matchesLocation) {
          onHand = onHand.plus(rOnHand);
          reserved = reserved.plus(rReserved);
          available = available.plus(rAvail);
        } else if (mode === 'DISPATCH' && locationIdBigInt === null && r.locationId !== null) {
          binnedAvailable = binnedAvailable.plus(rAvail);
        }
      } else {
        if (locationIdBigInt === null || r.locationId === locationIdBigInt) {
          if (r.stockStatus === 'QUARANTINED') quarantined = quarantined.plus(rOnHand);
          else if (r.stockStatus === 'DAMAGED') damaged = damaged.plus(rOnHand);
          else if (r.stockStatus === 'BLOCKED') blocked = blocked.plus(rOnHand);
          else if (r.stockStatus === 'EXPIRED') expired = expired.plus(rOnHand);
          else if (r.stockStatus === 'IN_TRANSIT') inTransit = inTransit.plus(rOnHand);
        }
      }
    }

    const nonAvailableBreakdown: string[] = [];
    if (reserved.greaterThan(0)) nonAvailableBreakdown.push(`${reserved.toFixed(2)} reserved`);
    if (quarantined.greaterThan(0)) nonAvailableBreakdown.push(`${quarantined.toFixed(2)} quarantined`);
    if (damaged.greaterThan(0)) nonAvailableBreakdown.push(`${damaged.toFixed(2)} damaged`);
    if (blocked.greaterThan(0)) nonAvailableBreakdown.push(`${blocked.toFixed(2)} blocked`);
    if (expired.greaterThan(0)) nonAvailableBreakdown.push(`${expired.toFixed(2)} expired`);
    if (inTransit.greaterThan(0)) nonAvailableBreakdown.push(`${inTransit.toFixed(2)} in transit`);

    return {
      inventoryItemId: params.inventoryItemId,
      warehouseId: params.warehouseId,
      locationId: params.locationId ?? null,
      uomCode: itemInfo?.stockUom?.code ?? '',
      isTransitWarehouse,
      quantityOnHand: onHand.toFixed(4),
      quantityReserved: reserved.toFixed(4),
      quantityAvailable: available.toFixed(4),
      binnedAvailable: binnedAvailable.toFixed(4),
      nonAvailableBreakdown,
    };
  }

  /**
   * Generate RFC 4180 CSV export of stock balances (US11 / T070)
   */
  async exportStockBalancesCsv(
    filter: StockBalanceFilter,
    actorEmployeeId?: string
  ): Promise<string> {
    const res = await this.queryStockBalancesInternal(
      {
        ...filter,
        page: 1,
        pageSize: 10000,
      },
      actorEmployeeId,
      10000
    );

    const headers = [
      'Inventory Code',
      'Item Name',
      'SKU',
      'Warehouse Code',
      'Warehouse Name',
      'Location Code',
      'Batch Number',
      'Status',
      'On Hand',
      'Reserved',
      'Available',
      'UoM',
      'Last Updated',
      'Branch',
      'Reorder Point',
      'Stock Health',
    ];

    const escapeCsv = (val: string | null | undefined) => {
      if (!val) return '""';
      const clean = val.replace(/"/g, '""');
      return `"${clean}"`;
    };

    const rows = res.data.map((b) => {
      const health = b.isOutOfStock ? 'OUT_OF_STOCK' : b.isLowStock ? 'LOW_STOCK' : 'IN_STOCK';
      return [
        escapeCsv(b.inventoryCode),
        escapeCsv(b.itemName),
        escapeCsv(b.sku),
        escapeCsv(b.warehouseCode),
        escapeCsv(b.warehouseName),
        escapeCsv(b.locationCode),
        escapeCsv(b.batchNumber),
        escapeCsv(b.stockStatus),
        b.quantityOnHand,
        b.quantityReserved,
        b.quantityAvailable,
        escapeCsv(b.stockUomName),
        escapeCsv(b.updatedAt),
        escapeCsv(b.branchName),
        escapeCsv(b.reorderPoint),
        escapeCsv(health),
      ];
    });

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Aggregated real-time KPI summary (US11 / T070)
   */
  async getStockKPISummary(
    companyId: string,
    warehouseId?: string,
    actorEmployeeId?: string
  ): Promise<StockKPISummary> {
    const companyIdBigInt = BigInt(companyId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const scope = await this.resolveEmployeeFacilityScope(companyIdBigInt, actorEmpIdBigInt);

    const andConditions: Record<string, unknown>[] = [
      { companyId: companyIdBigInt },
      { warehouse: STRICTLY_ACTIVE_WAREHOUSE_WHERE },
      {
        NOT: {
          AND: [
            { stockStatus: 'IN_TRANSIT' },
            { quantityOnHand: { lte: 0 } },
          ],
        },
      },
    ];

    if (!scope.isAllFacilities) {
      if (scope.allowedWarehouseIds.length === 0) {
        return this.getZeroKPISummary();
      }
      if (warehouseId) {
        const whId = BigInt(warehouseId);
        if (!scope.allowedWarehouseIds.includes(whId)) {
          return this.getZeroKPISummary();
        }
        andConditions.push({ warehouseId: whId });
      } else {
        andConditions.push({ warehouseId: { in: scope.allowedWarehouseIds } });
      }
    } else if (warehouseId) {
      andConditions.push({ warehouseId: BigInt(warehouseId) });
    }

    return await this.computeKPIForWhere({ AND: andConditions }, companyIdBigInt);
  }

  private buildOrderBy(
    sortBy: NonNullable<StockBalanceFilter['sortBy']>,
    sortOrder: NonNullable<StockBalanceFilter['sortOrder']>
  ): Record<string, unknown> {
    switch (sortBy) {
      case 'itemName':
        return { inventoryItem: { productVariant: { product: { name: sortOrder } } } };
      case 'inventoryCode':
        return { inventoryItem: { inventoryCode: sortOrder } };
      case 'warehouseName':
        return { warehouse: { name: sortOrder } };
      case 'onHand':
        return { quantityOnHand: sortOrder };
      case 'reserved':
        return { quantityReserved: sortOrder };
      case 'updatedAt':
      case 'available':
      default:
        return { updatedAt: sortOrder };
    }
  }

  private async loadReorderPolicyMap(
    companyId: bigint | undefined,
    inventoryItemIds: bigint[]
  ): Promise<Map<string, ReorderPolicyRecord>> {
    const map = new Map<string, ReorderPolicyRecord>();
    if (inventoryItemIds.length === 0) return map;

    const uniqueItemIds = Array.from(new Set(inventoryItemIds));
    const policies = await prisma.inventoryReorderPolicy.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        isActive: true,
        inventoryItemId: { in: uniqueItemIds },
      },
      select: {
        inventoryItemId: true,
        warehouseId: true,
        minStock: true,
        safetyStock: true,
        reorderPoint: true,
        maxStock: true,
        planningMethod: true,
      },
    });

    for (const policy of policies) {
      const key = `${policy.inventoryItemId.toString()}:${policy.warehouseId ? policy.warehouseId.toString() : 'DEFAULT'}`;
      map.set(key, policy);
    }

    return map;
  }

  private resolvePolicy(
    policyMap: Map<string, ReorderPolicyRecord>,
    inventoryItemId: bigint,
    warehouseId: bigint
  ): ReorderPolicyRecord | null {
    const itemKey = inventoryItemId.toString();
    return (
      policyMap.get(`${itemKey}:${warehouseId.toString()}`) ??
      policyMap.get(`${itemKey}:DEFAULT`) ??
      null
    );
  }

  private evaluateStockHealth(
    onHand: Decimal,
    available: Decimal,
    policy: ReorderPolicyRecord | null
  ): StockHealthEvaluation {
    const isOutOfStock = onHand.lessThanOrEqualTo(0);
    if (!policy) {
      return {
        isOutOfStock,
        isLowStock: false,
        reorderPoint: null,
        minStock: null,
        maxStock: null,
      };
    }

    const rp = new Decimal(policy.reorderPoint.toString());
    const ms = new Decimal(policy.minStock.toString());
    const maxS = new Decimal(policy.maxStock.toString());
    const threshold = rp.greaterThan(0) ? rp : ms;
    const isLowStock = !isOutOfStock && threshold.greaterThan(0) && available.lessThanOrEqualTo(threshold);

    return {
      isOutOfStock,
      isLowStock,
      reorderPoint: rp.toFixed(4),
      minStock: ms.toFixed(4),
      maxStock: maxS.toFixed(4),
    };
  }

  private mapBalanceToDTO(
    b: any,
    policyMap: Map<string, ReorderPolicyRecord>
  ): StockBalanceDTO {
    const p = b.inventoryItem.productVariant.product;
    const v = b.inventoryItem.productVariant;
    const itemName = v.variantName !== 'Default Variant' ? `${p.name} - ${v.variantName}` : p.name;

    const onHand = new Decimal(b.quantityOnHand.toString());
    const reserved = new Decimal(b.quantityReserved.toString());
    const isSellableStatus = b.stockStatus === 'AVAILABLE';
    const available = isSellableStatus
      ? Decimal.max(0, onHand.minus(reserved))
      : new Decimal(0);

    const policy = isSellableStatus
      ? this.resolvePolicy(policyMap, b.inventoryItemId, b.warehouseId)
      : null;
    const health = isSellableStatus
      ? this.evaluateStockHealth(onHand, available, policy)
      : {
          isOutOfStock: false,
          isLowStock: false,
          reorderPoint: null,
          minStock: null,
          maxStock: null,
        };

    return {
      id: b.id.toString(),
      companyId: b.companyId.toString(),
      inventoryItemId: b.inventoryItemId.toString(),
      inventoryCode: b.inventoryItem.inventoryCode,
      itemName,
      sku: v.sku,
      stockUomName: b.inventoryItem.stockUom.code,
      warehouseId: b.warehouseId.toString(),
      warehouseName: b.warehouse.name,
      warehouseCode: b.warehouse.warehouseCode,
      branchId: b.warehouse.branch?.id ? b.warehouse.branch.id.toString() : undefined,
      branchName: b.warehouse.branch?.name ?? undefined,
      warehouseStatusCode: b.warehouse.warehouseStatus?.code ?? undefined,
      categoryName: p.category?.name ?? null,
      locationId: b.locationId ? b.locationId.toString() : null,
      locationCode: b.location ? b.location.locationCode : null,
      locationName: b.location ? b.location.name : null,
      batchId: b.batchId ? b.batchId.toString() : null,
      batchNumber: b.batch ? b.batch.batchNumber : null,
      expiryDate: b.batch?.expiryDate ? b.batch.expiryDate.toISOString() : null,
      stockStatus: b.stockStatus as StockStatus,
      quantityOnHand: onHand.toFixed(4),
      quantityReserved: reserved.toFixed(4),
      quantityAvailable: available.toFixed(4),
      reorderPoint: health.reorderPoint,
      minStock: health.minStock,
      maxStock: health.maxStock,
      isLowStock: health.isLowStock,
      isOutOfStock: health.isOutOfStock,
      unitCost: null,
      totalValuation: null,
      updatedAt: b.updatedAt.toISOString(),
    };
  }

  private async computeKPIForWhere(
    where: Record<string, unknown>,
    companyId?: bigint
  ): Promise<StockKPISummary> {
    const allBalances = await prisma.stockBalance.findMany({
      where,
      select: {
        inventoryItemId: true,
        warehouseId: true,
        stockStatus: true,
        quantityOnHand: true,
        quantityReserved: true,
      },
    });

    const policyMap = await this.loadReorderPolicyMap(
      companyId,
      allBalances.map((b) => b.inventoryItemId)
    );

    let sumOnHand = new Decimal(0);
    let sumReserved = new Decimal(0);
    let sumAvailable = new Decimal(0);
    let sumInTransit = new Decimal(0);
    let sumQuarantined = new Decimal(0);
    let sumDamaged = new Decimal(0);
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const uniqueItemIds = new Set<string>();

    for (const b of allBalances) {
      uniqueItemIds.add(b.inventoryItemId.toString());
      const onHand = new Decimal(b.quantityOnHand.toString());
      const reserved = new Decimal(b.quantityReserved.toString());

      if (b.stockStatus !== 'IN_TRANSIT') {
        sumOnHand = sumOnHand.plus(onHand);
      }

      if (b.stockStatus === 'AVAILABLE') {
        const rowAvailable = Decimal.max(0, onHand.minus(reserved));
        sumReserved = sumReserved.plus(reserved);
        sumAvailable = sumAvailable.plus(rowAvailable);

        const policy = this.resolvePolicy(policyMap, b.inventoryItemId, b.warehouseId);
        const health = this.evaluateStockHealth(onHand, rowAvailable, policy);
        if (health.isOutOfStock) {
          outOfStockCount++;
        } else if (health.isLowStock) {
          lowStockCount++;
        }
      } else if (b.stockStatus === 'IN_TRANSIT') {
        sumInTransit = sumInTransit.plus(onHand);
      } else if (b.stockStatus === 'QUARANTINED') {
        sumQuarantined = sumQuarantined.plus(onHand);
      } else if (b.stockStatus === 'DAMAGED') {
        sumDamaged = sumDamaged.plus(onHand);
      }
    }

    return {
      totalItemsTracked: uniqueItemIds.size,
      totalQuantityOnHand: sumOnHand.toFixed(4),
      totalQuantityReserved: sumReserved.toFixed(4),
      totalQuantityAvailable: sumAvailable.toFixed(4),
      lowStockCount,
      outOfStockCount,
      inTransitQuantity: sumInTransit.toFixed(4),
      quarantinedQuantity: sumQuarantined.toFixed(4),
      damagedQuantity: sumDamaged.toFixed(4),
    };
  }

  private computeKPIFromDTOs(rows: StockBalanceDTO[]): StockKPISummary {
    let sumOnHand = new Decimal(0);
    let sumReserved = new Decimal(0);
    let sumAvailable = new Decimal(0);
    let sumInTransit = new Decimal(0);
    let sumQuarantined = new Decimal(0);
    let sumDamaged = new Decimal(0);
    let lowStockCount = 0;
    let outOfStockCount = 0;
    const uniqueItemIds = new Set<string>();

    for (const r of rows) {
      uniqueItemIds.add(r.inventoryItemId);
      const onHand = new Decimal(r.quantityOnHand);
      const reserved = new Decimal(r.quantityReserved);

      if (r.stockStatus !== 'IN_TRANSIT') {
        sumOnHand = sumOnHand.plus(onHand);
      }

      if (r.stockStatus === 'AVAILABLE') {
        sumReserved = sumReserved.plus(reserved);
        sumAvailable = sumAvailable.plus(new Decimal(r.quantityAvailable));

        if (r.isOutOfStock) {
          outOfStockCount++;
        } else if (r.isLowStock) {
          lowStockCount++;
        }
      } else if (r.stockStatus === 'IN_TRANSIT') {
        sumInTransit = sumInTransit.plus(onHand);
      } else if (r.stockStatus === 'QUARANTINED') {
        sumQuarantined = sumQuarantined.plus(onHand);
      } else if (r.stockStatus === 'DAMAGED') {
        sumDamaged = sumDamaged.plus(onHand);
      }
    }

    return {
      totalItemsTracked: uniqueItemIds.size,
      totalQuantityOnHand: sumOnHand.toFixed(4),
      totalQuantityReserved: sumReserved.toFixed(4),
      totalQuantityAvailable: sumAvailable.toFixed(4),
      lowStockCount,
      outOfStockCount,
      inTransitQuantity: sumInTransit.toFixed(4),
      quarantinedQuantity: sumQuarantined.toFixed(4),
      damagedQuantity: sumDamaged.toFixed(4),
    };
  }

  private getZeroKPISummary(): StockKPISummary {
    return {
      totalItemsTracked: 0,
      totalQuantityOnHand: '0.0000',
      totalQuantityReserved: '0.0000',
      totalQuantityAvailable: '0.0000',
      lowStockCount: 0,
      outOfStockCount: 0,
      inTransitQuantity: '0.0000',
      quarantinedQuantity: '0.0000',
      damagedQuantity: '0.0000',
    };
  }
}

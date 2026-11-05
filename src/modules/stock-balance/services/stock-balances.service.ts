/**
 * Stock Balances, Facility Scoping & KPI Analytics Service
 * Feature: 007-stock-balance-engine (US10 / T066, US11 / T070)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type {
  StockBalanceFilter,
  StockBalanceDTO,
  StockKPISummary,
  PaginatedStockBalancesResponse,
  StockStatus,
} from '../types/stock-balance.types';

export interface EmployeeFacilityScope {
  isAllFacilities: boolean;
  allowedWarehouseIds: bigint[];
}

export class StockBalancesService {
  /**
   * Resolve an employee's authorized facility scope (US10 / T066)
   * Restricts warehouse access based on employee branch assignment unless granted global access
   */
  async resolveEmployeeFacilityScope(
    companyId: bigint,
    employeeId?: bigint | null
  ): Promise<EmployeeFacilityScope> {
    if (!employeeId) {
      // Default system/super-admin has access to all facilities
      return { isAllFacilities: true, allowedWarehouseIds: [] };
    }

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

    // If employee is explicitly assigned to a branch, restrict to that branch's warehouses
    if (employee.primaryBranchId && employee.primaryBranch?.warehouses) {
      const allowedWhIds = employee.primaryBranch.warehouses.map((w) => w.id);
      return {
        isAllFacilities: false,
        allowedWarehouseIds: allowedWhIds,
      };
    }

    return { isAllFacilities: true, allowedWarehouseIds: [] };
  }

  /**
   * Query multi-dimensional stock balances with facility scoping, search, and pagination (US11 / T070)
   */
  async getStockBalances(
    filter: StockBalanceFilter,
    actorEmployeeId?: string
  ): Promise<PaginatedStockBalancesResponse> {
    const page = Math.max(filter.page || 1, 1);
    const pageSize = Math.min(Math.max(filter.pageSize || 50, 1), 200);
    const skip = (page - 1) * pageSize;

    const companyIdBigInt = filter.companyId ? BigInt(filter.companyId) : undefined;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    // 1. Resolve facility scoping
    let scope: EmployeeFacilityScope = { isAllFacilities: true, allowedWarehouseIds: [] };
    if (companyIdBigInt) {
      scope = await this.resolveEmployeeFacilityScope(companyIdBigInt, actorEmpIdBigInt);
    }

    const where: any = {};
    if (companyIdBigInt) where.companyId = companyIdBigInt;

    // Apply facility scoping
    if (!scope.isAllFacilities) {
      if (filter.warehouseId) {
        const whIdBigInt = BigInt(filter.warehouseId);
        if (!scope.allowedWarehouseIds.includes(whIdBigInt)) {
          // Employee has no access to this warehouse -> return empty set
          return {
            data: [],
            pagination: { page, pageSize, totalRecords: 0, totalPages: 0 },
            kpi: this.getZeroKPISummary(),
          };
        }
        where.warehouseId = whIdBigInt;
      } else {
        where.warehouseId = { in: scope.allowedWarehouseIds };
      }
    } else if (filter.warehouseId) {
      where.warehouseId = BigInt(filter.warehouseId);
    }

    if (filter.branchId) {
      where.warehouse = { branchId: BigInt(filter.branchId) };
    }
    if (filter.locationId) {
      where.locationId = BigInt(filter.locationId);
    }
    if (filter.inventoryItemId) {
      where.inventoryItemId = BigInt(filter.inventoryItemId);
    }
    if (filter.batchId) {
      where.batchId = BigInt(filter.batchId);
    }
    if (filter.stockStatus) {
      where.stockStatus = filter.stockStatus;
    }

    if (filter.outOfStockOnly) {
      where.quantityOnHand = { lte: 0 };
    }

    if (filter.search) {
      const q = filter.search.trim();
      where.OR = [
        {
          inventoryItem: {
            inventoryCode: { contains: q, mode: 'insensitive' },
          },
        },
        {
          inventoryItem: {
            productVariant: {
              sku: { contains: q, mode: 'insensitive' },
            },
          },
        },
        {
          inventoryItem: {
            productVariant: {
              product: {
                name: { contains: q, mode: 'insensitive' },
              },
            },
          },
        },
        {
          warehouse: {
            name: { contains: q, mode: 'insensitive' },
          },
        },
      ];
    }

    // 2. Fetch paginated records and count
    const [balances, totalRecords] = await Promise.all([
      prisma.stockBalance.findMany({
        where,
        include: {
          inventoryItem: {
            include: {
              stockUom: true,
              productVariant: {
                include: { product: true },
              },
            },
          },
          warehouse: true,
          location: true,
          batch: true,
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.stockBalance.count({ where }),
    ]);

    // 3. Compute KPI summary for filtered domain
    const kpi = await this.computeKPIForWhere(where);

    const data: StockBalanceDTO[] = balances.map((b) => {
      const p = b.inventoryItem.productVariant.product;
      const v = b.inventoryItem.productVariant;
      const itemName = v.variantName !== 'Default Variant' ? `${p.name} - ${v.variantName}` : p.name;

      const onHand = new Decimal(b.quantityOnHand.toString());
      const reserved = new Decimal(b.quantityReserved.toString());
      const available = Decimal.max(0, onHand.minus(reserved));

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
        reorderPoint: null,
        minStock: null,
        maxStock: null,
        unitCost: null,
        totalValuation: null,
        updatedAt: b.updatedAt.toISOString(),
      };
    });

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
   * Generate RFC 4180 CSV export of stock balances (US11 / T070)
   */
  async exportStockBalancesCsv(
    filter: StockBalanceFilter,
    actorEmployeeId?: string
  ): Promise<string> {
    const res = await this.getStockBalances(
      {
        ...filter,
        page: 1,
        pageSize: 2000,
      },
      actorEmployeeId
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
    ];

    const escapeCsv = (val: string | null | undefined) => {
      if (!val) return '""';
      const clean = val.replace(/"/g, '""');
      return `"${clean}"`;
    };

    const rows = res.data.map((b) => [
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
    ]);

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

    const where: any = { companyId: companyIdBigInt };
    if (!scope.isAllFacilities) {
      if (warehouseId) {
        const whId = BigInt(warehouseId);
        if (!scope.allowedWarehouseIds.includes(whId)) {
          return this.getZeroKPISummary();
        }
        where.warehouseId = whId;
      } else {
        where.warehouseId = { in: scope.allowedWarehouseIds };
      }
    } else if (warehouseId) {
      where.warehouseId = BigInt(warehouseId);
    }

    return await this.computeKPIForWhere(where);
  }

  private async computeKPIForWhere(where: any): Promise<StockKPISummary> {
    const allBalances = await prisma.stockBalance.findMany({
      where,
      select: {
        inventoryItemId: true,
        stockStatus: true,
        quantityOnHand: true,
        quantityReserved: true,
      },
    });

    let sumOnHand = new Decimal(0);
    let sumReserved = new Decimal(0);
    let sumInTransit = new Decimal(0);
    let sumQuarantined = new Decimal(0);
    let sumDamaged = new Decimal(0);
    let outOfStockCount = 0;

    const uniqueItemIds = new Set<string>();

    for (const b of allBalances) {
      uniqueItemIds.add(b.inventoryItemId.toString());
      const onHand = new Decimal(b.quantityOnHand.toString());
      const reserved = new Decimal(b.quantityReserved.toString());

      sumOnHand = sumOnHand.plus(onHand);
      sumReserved = sumReserved.plus(reserved);

      if (b.stockStatus === 'IN_TRANSIT') {
        sumInTransit = sumInTransit.plus(onHand);
      } else if (b.stockStatus === 'QUARANTINED') {
        sumQuarantined = sumQuarantined.plus(onHand);
      } else if (b.stockStatus === 'DAMAGED') {
        sumDamaged = sumDamaged.plus(onHand);
      }

      if (onHand.lessThanOrEqualTo(0)) {
        outOfStockCount++;
      }
    }

    const available = Decimal.max(0, sumOnHand.minus(sumReserved));

    return {
      totalItemsTracked: uniqueItemIds.size,
      totalQuantityOnHand: sumOnHand.toFixed(4),
      totalQuantityReserved: sumReserved.toFixed(4),
      totalQuantityAvailable: available.toFixed(4),
      lowStockCount: 0,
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

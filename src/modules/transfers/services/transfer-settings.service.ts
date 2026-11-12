/**
 * Transfer Settings & Singleton Virtual Transit Warehouse Service
 * Feature: 011-inventory-transfers (T010)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';

export interface TransferSettingsDto {
  id: string;
  companyId: string;
  transitWarehouseId: string;
  transitWarehouseCode: string;
  transitWarehouseName: string;
  allowPartialDispatch: boolean;
  allowPartialReceipt: boolean;
  allowOverReceipt: boolean;
  requirePhotoOnDamage: boolean;
  defaultAgingSlaHours: number;
  approvalPolicyId: string | null;
}

export interface UpdateTransferSettingsInput {
  companyId: string | bigint;
  allowPartialDispatch?: boolean;
  allowPartialReceipt?: boolean;
  allowOverReceipt?: boolean;
  requirePhotoOnDamage?: boolean;
  defaultAgingSlaHours?: number;
  approvalPolicyId?: string | null;
  actorEmployeeId?: string | bigint;
}

export const VIRTUAL_TRANSIT_WAREHOUSE_CODE = 'WH-TRANSIT-VIRTUAL';

export class TransferSettingsService {
  /**
   * Ensures the singleton Company-Wide Virtual Transit Warehouse and
   * InventoryTransferSetting record exist for the company, and returns them.
   */
  async getOrCreateSettings(
    companyId: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<TransferSettingsDto> {
    const db = externalTx ?? prisma;
    const compId = BigInt(companyId);

    const existing = await db.inventoryTransferSetting.findUnique({
      where: { companyId: compId },
      include: {
        transitWarehouse: {
          select: {
            id: true,
            warehouseCode: true,
            name: true,
          },
        },
      },
    });

    if (existing) {
      return this.mapToDto(existing);
    }

    // Find primary/first active branch for the company to anchor the company-wide virtual transit warehouse
    let branch = await db.branch.findFirst({
      where: { companyId: compId, isActive: true },
      orderBy: { id: 'asc' },
    });

    if (!branch) {
      branch = await db.branch.findFirst({
        where: { companyId: compId },
        orderBy: { id: 'asc' },
      });
    }

    if (!branch) {
      let branchType = await db.branchType.findFirst({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      });
      if (!branchType) {
        branchType = await db.branchType.create({
          data: {
            code: 'HEAD_OFFICE',
            name: 'Corporate Headquarters',
            isActive: true,
          },
        });
      }
      branch = await db.branch.create({
        data: {
          companyId: compId,
          branchCode: 'BR-HQ-DEFAULT',
          name: 'Corporate Headquarters',
          branchTypeId: branchType.id,
          isActive: true,
        },
      });
    }

    // Find or create a warehouse type & status
    let whType = await db.warehouseType.findFirst({
      where: { code: 'TRANSIT' },
    });
    if (!whType) {
      whType = await db.warehouseType.findFirst({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      });
    }
    if (!whType) {
      whType = await db.warehouseType.create({
        data: {
          code: 'TRANSIT',
          name: 'Virtual Transit Warehouse',
          description: 'Logical in-transit custody facility for inter-warehouse transfers',
          isActive: true,
        },
      });
    }

    let whStatus = await db.warehouseStatus.findFirst({
      where: { code: 'ACTIVE' },
    });
    if (!whStatus) {
      whStatus = await db.warehouseStatus.findFirst({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      });
    }
    if (!whStatus) {
      whStatus = await db.warehouseStatus.create({
        data: {
          code: 'ACTIVE',
          name: 'Active',
          isActive: true,
        },
      });
    }

    // Find or create the singleton Virtual Transit Warehouse
    let transitWh = await db.warehouse.findFirst({
      where: {
        branch: { companyId: compId },
        warehouseCode: VIRTUAL_TRANSIT_WAREHOUSE_CODE,
      },
    });

    if (!transitWh) {
      transitWh = await db.warehouse.create({
        data: {
          branchId: branch.id,
          warehouseTypeId: whType.id,
          warehouseStatusId: whStatus.id,
          warehouseCode: VIRTUAL_TRANSIT_WAREHOUSE_CODE,
          name: 'Company-Wide Virtual Transit Warehouse',
          description:
            'Singleton logical transit warehouse holding in-transit stock custody between dispatch and destination receipt.',
          allowNegativeStock: false,
          isCentral: true,
        },
      });
    }

    // Upsert the singleton InventoryTransferSetting for this company
    const created = await db.inventoryTransferSetting.upsert({
      where: { companyId: compId },
      create: {
        companyId: compId,
        transitWarehouseId: transitWh.id,
        allowPartialDispatch: true,
        allowPartialReceipt: true,
        allowOverReceipt: false,
        requirePhotoOnDamage: true,
        defaultAgingSlaHours: 48,
      },
      update: {},
      include: {
        transitWarehouse: {
          select: {
            id: true,
            warehouseCode: true,
            name: true,
          },
        },
      },
    });

    return this.mapToDto(created);
  }

  /**
   * Updates transfer governance policies for a company.
   */
  async updateSettings(
    input: UpdateTransferSettingsInput,
    externalTx?: Prisma.TransactionClient
  ): Promise<TransferSettingsDto> {
    const db = externalTx ?? prisma;
    const compId = BigInt(input.companyId);

    // Ensure baseline exists first
    await this.getOrCreateSettings(compId, db);

    if (input.defaultAgingSlaHours !== undefined && input.defaultAgingSlaHours < 1) {
      throw new Error('Default aging SLA hours must be at least 1 hour');
    }

    const updated = await db.inventoryTransferSetting.update({
      where: { companyId: compId },
      data: {
        ...(input.allowPartialDispatch !== undefined && {
          allowPartialDispatch: input.allowPartialDispatch,
        }),
        ...(input.allowPartialReceipt !== undefined && {
          allowPartialReceipt: input.allowPartialReceipt,
        }),
        ...(input.allowOverReceipt !== undefined && {
          allowOverReceipt: input.allowOverReceipt,
        }),
        ...(input.requirePhotoOnDamage !== undefined && {
          requirePhotoOnDamage: input.requirePhotoOnDamage,
        }),
        ...(input.defaultAgingSlaHours !== undefined && {
          defaultAgingSlaHours: input.defaultAgingSlaHours,
        }),
        ...(input.approvalPolicyId !== undefined && {
          approvalPolicyId: input.approvalPolicyId,
        }),
      },
      include: {
        transitWarehouse: {
          select: {
            id: true,
            warehouseCode: true,
            name: true,
          },
        },
      },
    });

    return this.mapToDto(updated);
  }

  /**
   * Resolves the singleton Virtual Transit Warehouse ID for a company.
   */
  async getTransitWarehouseId(
    companyId: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<bigint> {
    const settings = await this.getOrCreateSettings(companyId, externalTx);
    return BigInt(settings.transitWarehouseId);
  }

  /**
   * Checks whether a given warehouse ID is a Virtual Transit Warehouse.
   */
  async isTransitWarehouse(
    warehouseId: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<boolean> {
    const db = externalTx ?? prisma;
    const whId = BigInt(warehouseId);

    const wh = await db.warehouse.findUnique({
      where: { id: whId },
      select: {
        id: true,
        warehouseCode: true,
        transitWarehouseSettings: { select: { id: true } },
      },
    });

    if (!wh) return false;
    return (
      wh.warehouseCode === VIRTUAL_TRANSIT_WAREHOUSE_CODE ||
      wh.transitWarehouseSettings.length > 0
    );
  }

  /**
   * Enforces that a warehouse is NOT the Virtual Transit Warehouse (used to block
   * direct user transfer origin/destination selection, POS sales, or commercial reservations).
   */
  async assertNotTransitWarehouse(
    warehouseId: string | bigint,
    operationName: string,
    externalTx?: Prisma.TransactionClient
  ): Promise<void> {
    const isTransit = await this.isTransitWarehouse(warehouseId, externalTx);
    if (isTransit) {
      throw new Error(
        `Virtual Transit Warehouse (${warehouseId.toString()}) cannot be used directly for ${operationName}`
      );
    }
  }

  /**
   * Ensures a quarantine / damaged storage location exists in the destination warehouse
   * for segregating damaged transfer receipts.
   */
  async getOrCreateQuarantineLocation(
    warehouseId: string | bigint,
    externalTx?: Prisma.TransactionClient
  ): Promise<bigint> {
    const db = externalTx ?? prisma;
    const whId = BigInt(warehouseId);

    const existingLoc = await db.warehouseLocation.findFirst({
      where: {
        warehouseId: whId,
        locationCode: 'BIN-QUARANTINE-DMG',
      },
    });

    if (existingLoc) {
      return existingLoc.id;
    }

    let locType = await db.locationType.findFirst({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });

    if (!locType) {
      locType = await db.locationType.create({
        data: {
          code: 'QUARANTINE',
          name: 'Quarantine & Inspection Bin',
          isActive: true,
        },
      });
    }

    const createdLoc = await db.warehouseLocation.create({
      data: {
        warehouseId: whId,
        locationTypeId: locType.id,
        locationCode: 'BIN-QUARANTINE-DMG',
        name: 'Damaged & Quarantine Inspection Hold',
        isActive: true,
      },
    });

    return createdLoc.id;
  }

  private mapToDto(record: {
    id: number;
    companyId: bigint;
    transitWarehouseId: bigint;
    allowPartialDispatch: boolean;
    allowPartialReceipt: boolean;
    allowOverReceipt: boolean;
    requirePhotoOnDamage: boolean;
    defaultAgingSlaHours: number;
    approvalPolicyId: string | null;
    transitWarehouse: {
      id: bigint;
      warehouseCode: string;
      name: string;
    };
  }): TransferSettingsDto {
    return {
      id: record.id.toString(),
      companyId: record.companyId.toString(),
      transitWarehouseId: record.transitWarehouseId.toString(),
      transitWarehouseCode: record.transitWarehouse.warehouseCode,
      transitWarehouseName: record.transitWarehouse.name,
      allowPartialDispatch: record.allowPartialDispatch,
      allowPartialReceipt: record.allowPartialReceipt,
      allowOverReceipt: record.allowOverReceipt,
      requirePhotoOnDamage: record.requirePhotoOnDamage,
      defaultAgingSlaHours: record.defaultAgingSlaHours,
      approvalPolicyId: record.approvalPolicyId,
    };
  }
}

export const transferSettingsService = new TransferSettingsService();

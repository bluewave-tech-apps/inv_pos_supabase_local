import { prisma } from "@/lib/db/prisma";
import {
  CreateWarehouseInput,
  UpdateWarehouseInput,
  UpdateWarehouseStatusInput,
  CreateWarehouseZoneInput,
  CreateWarehouseLocationInput,
  ConfigureStorageConditionInput,
} from "../schemas/warehouse.schema";
import {
  WarehouseDetailDTO,
  WarehouseListItemDTO,
  WarehouseLocationTreeNode,
  WarehouseUsageBreakdown,
  WarehouseUsageCategory,
  WarehouseUsageItem,
} from "../types/warehouse.types";
import {
  ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
  DELETED_WAREHOUSE_STATUS_CODE,
} from "../utils/warehouse-filters";

export interface WarehouseScopeFilter {
  isUnrestricted: boolean;
  allowedBranchIds: bigint[];
  allowedWarehouseIds: bigint[];
  deniedBranchIds?: bigint[];
  deniedWarehouseIds?: bigint[];
}

export interface ListWarehousesOptions {
  branchId?: string | bigint;
  scope?: WarehouseScopeFilter;
}

type PrismaLike = Pick<typeof prisma, keyof typeof prisma>;

function mapWarehouseToListDTO(w: any): WarehouseListItemDTO {
  const isOperational = w.warehouseStatus?.isActive ?? false;
  return {
    id: w.id.toString(),
    branchId: w.branchId.toString(),
    branchCode: w.branch?.branchCode ?? "",
    branchName: w.branch?.name ?? "Branch",
    warehouseCode: w.warehouseCode,
    name: w.name,
    description: w.description ?? null,
    warehouseTypeId: w.warehouseTypeId,
    warehouseTypeCode: w.warehouseType?.code ?? "",
    warehouseTypeName: w.warehouseType?.name ?? "Type",
    warehouseStatusId: w.warehouseStatusId,
    warehouseStatusCode: w.warehouseStatus?.code ?? "",
    warehouseStatusName: w.warehouseStatus?.name ?? "Status",
    isOperational,
    isActive: isOperational,
    allowNegativeStock: w.allowNegativeStock,
    isCentral: Boolean(w.isCentral),
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

export class WarehouseService {
  /**
   * Create physical warehouse
   */
  static async createWarehouse(input: CreateWarehouseInput) {
    const normalizedCode = input.warehouseCode.trim().toUpperCase();
    const [branch, warehouseType, warehouseStatus, existingActive] =
      await Promise.all([
        prisma.branch.findUnique({ where: { id: input.branchId } }),
        prisma.warehouseType.findUnique({
          where: { id: input.warehouseTypeId },
        }),
        prisma.warehouseStatus.findUnique({
          where: { id: input.warehouseStatusId },
        }),
        prisma.warehouse.findFirst({
          where: {
            branchId: input.branchId,
            warehouseCode: normalizedCode,
            deletedAt: null,
          },
          select: { id: true },
        }),
      ]);

    if (!branch || !branch.isActive) {
      throw new Error(`Branch ID ${input.branchId} is invalid or inactive`);
    }
    if (!warehouseType || !warehouseType.isActive) {
      throw new Error(
        `Warehouse type ID ${input.warehouseTypeId} is invalid or inactive`,
      );
    }
    if (!warehouseStatus) {
      throw new Error(
        `Warehouse status ID ${input.warehouseStatusId} not found`,
      );
    }
    if (warehouseStatus.code === DELETED_WAREHOUSE_STATUS_CODE) {
      throw new Error(
        "Cannot assign system DELETED status when creating a warehouse",
      );
    }
    if (existingActive) {
      throw new Error(
        `Warehouse code '${normalizedCode}' already exists in this branch`,
      );
    }

    return prisma.warehouse.create({
      data: {
        branchId: input.branchId,
        warehouseTypeId: input.warehouseTypeId,
        warehouseStatusId: input.warehouseStatusId,
        warehouseCode: normalizedCode,
        name: input.name.trim(),
        description: input.description ? input.description.trim() : null,
        allowNegativeStock: input.allowNegativeStock ?? false,
        isCentral: input.isCentral ?? false,
      },
    });
  }

  /**
   * Compute categorized reference breakdown across all ERP relations for a warehouse
   */
  static async getWarehouseUsage(
    warehouseId: bigint | string,
    db: PrismaLike = prisma,
  ): Promise<WarehouseUsageBreakdown> {
    const wid = BigInt(warehouseId);

    const [
      stockBalances,
      inventoryTransactions,
      inventoryTransactionLines,
      inventoryLedgerEntries,
      stockReservationLines,
      stockReconciliations,
      inventoryCountSessions,
      inventoryCountPlanScopes,
      inventoryCountSnapshotItems,
      inventoryCountOperationalLocks,
      inventoryCountAutomationRules,
      purchaseOrders,
      purchaseReceipts,
      purchaseReceiptReversals,
      purchaseReturnLines,
      salesOrderLines,
      salesInvoices,
      salesInvoiceLines,
      salesReturnLines,
      refundInspections,
      refundItemDispositions,
      inventoryTransfers,
      inventoryTransferSettings,
      fulfillments,
      pickingTasks,
      salesFulfillments,
      fulfillmentConfigurations,
      storeWarehouses,
      posTerminals,
      posTerminalWarehouses,
      posSuspendedCartLines,
      salesChannelFulfillmentLocations,
      salesChannelInventoryAllocations,
      promotionScopes,
      promotionRewards,
      assignmentScopes,
      userPermissionOverrides,
      approvalPolicies,
      warehouseZones,
      warehouseLocations,
      warehouseAddresses,
      warehouseStorageConditions,
      warehouseServiceBranches,
      inventoryItemWarehouseSettings,
      inventoryReorderPolicies,
      inventoryReorderPolicyHistory,
      inventoryItemStorageConstraints,
    ] = await Promise.all([
      db.stockBalance.count({ where: { warehouseId: wid } }),
      db.inventoryTransaction.count({
        where: { OR: [{ warehouseId: wid }, { destinationWarehouseId: wid }] },
      }),
      db.inventoryTransactionLine.count({ where: { warehouseId: wid } }),
      db.inventoryLedgerEntry.count({ where: { warehouseId: wid } }),
      db.stockReservationLine.count({ where: { warehouseId: wid } }),
      db.stockReconciliation.count({ where: { warehouseId: wid } }),
      db.inventoryCountSession.count({ where: { warehouseId: wid } }),
      db.inventoryCountPlanScope.count({ where: { warehouseId: wid } }),
      db.inventoryCountSnapshotItem.count({ where: { warehouseId: wid } }),
      db.inventoryCountOperationalLock.count({ where: { warehouseId: wid } }),
      db.inventoryCountAutomationRule.count({
        where: { targetWarehouseId: wid },
      }),
      db.purchaseOrder.count({ where: { warehouseId: wid } }),
      db.purchaseReceipt.count({ where: { warehouseId: wid } }),
      db.purchaseReceiptReversal.count({ where: { warehouseId: wid } }),
      db.purchaseReturnLine.count({ where: { warehouseId: wid } }),
      db.salesOrderLine.count({ where: { warehouseId: wid } }),
      db.salesInvoice.count({ where: { warehouseId: wid } }),
      db.salesInvoiceLine.count({ where: { warehouseId: wid } }),
      db.salesReturnLine.count({ where: { destinationWarehouseId: wid } }),
      db.refundInspection.count({ where: { warehouseId: wid } }),
      db.refundItemDisposition.count({ where: { warehouseId: wid } }),
      db.inventoryTransfer.count({
        where: {
          OR: [{ sourceWarehouseId: wid }, { destinationWarehouseId: wid }],
        },
      }),
      db.inventoryTransferSetting.count({ where: { transitWarehouseId: wid } }),
      db.fulfillment.count({ where: { warehouseId: wid } }),
      db.pickingTask.count({ where: { warehouseId: wid } }),
      db.salesFulfillment.count({ where: { warehouseId: wid } }),
      db.fulfillmentConfiguration.count({ where: { warehouseId: wid } }),
      db.storeWarehouse.count({ where: { warehouseId: wid } }),
      db.posTerminal.count({ where: { assignedWarehouseId: wid } }),
      db.posTerminalWarehouse.count({ where: { warehouseId: wid } }),
      db.posSuspendedCartLine.count({ where: { warehouseId: wid } }),
      db.salesChannelFulfillmentLocation.count({ where: { warehouseId: wid } }),
      db.salesChannelInventoryAllocation.count({ where: { warehouseId: wid } }),
      db.promotionScope.count({ where: { warehouseId: wid } }),
      db.promotionReward.count({ where: { giftWarehouseId: wid } }),
      db.assignmentScope.count({ where: { warehouseId: wid } }),
      db.userPermissionOverride.count({ where: { warehouseId: wid } }),
      db.approvalPolicy.count({ where: { warehouseId: wid } }),
      db.warehouseZone.count({ where: { warehouseId: wid } }),
      db.warehouseLocation.count({ where: { warehouseId: wid } }),
      db.warehouseAddress.count({ where: { warehouseId: wid } }),
      db.warehouseStorageCondition.count({ where: { warehouseId: wid } }),
      db.warehouseServiceBranch.count({ where: { warehouseId: wid } }),
      db.inventoryItemWarehouseSetting.count({ where: { warehouseId: wid } }),
      db.inventoryReorderPolicy.count({ where: { warehouseId: wid } }),
      db.inventoryReorderPolicyHistory.count({ where: { warehouseId: wid } }),
      db.inventoryItemStorageConstraint.count({ where: { warehouseId: wid } }),
    ]);

    const buildCategory = (
      key: WarehouseUsageCategory["key"],
      rawItems: WarehouseUsageItem[],
    ): WarehouseUsageCategory => {
      const items = rawItems.filter((i) => i.count > 0);
      const count = items.reduce((sum, i) => sum + i.count, 0);
      return { key, count, items };
    };

    const categories: WarehouseUsageCategory[] = [
      buildCategory("inventory_stock", [
        { key: "stockBalances", count: stockBalances },
        { key: "inventoryTransactions", count: inventoryTransactions },
        { key: "inventoryTransactionLines", count: inventoryTransactionLines },
        { key: "inventoryLedgerEntries", count: inventoryLedgerEntries },
        { key: "stockReservationLines", count: stockReservationLines },
        { key: "stockReconciliations", count: stockReconciliations },
        {
          key: "stockCounts",
          count:
            inventoryCountSessions +
            inventoryCountPlanScopes +
            inventoryCountSnapshotItems +
            inventoryCountOperationalLocks +
            inventoryCountAutomationRules,
        },
      ]),
      buildCategory("purchasing_sales", [
        { key: "purchaseOrders", count: purchaseOrders },
        {
          key: "purchaseReceipts",
          count: purchaseReceipts + purchaseReceiptReversals,
        },
        { key: "purchaseReturns", count: purchaseReturnLines },
        { key: "salesOrderLines", count: salesOrderLines },
        { key: "salesInvoices", count: salesInvoices + salesInvoiceLines },
        {
          key: "salesReturnsAndRefunds",
          count: salesReturnLines + refundInspections + refundItemDispositions,
        },
      ]),
      buildCategory("transfers_fulfillment", [
        { key: "inventoryTransfers", count: inventoryTransfers },
        { key: "transitSettings", count: inventoryTransferSettings },
        { key: "fulfillments", count: fulfillments + salesFulfillments },
        { key: "pickingTasks", count: pickingTasks },
        { key: "fulfillmentConfigurations", count: fulfillmentConfigurations },
      ]),
      buildCategory("channels_pos_rbac", [
        { key: "storeLinks", count: storeWarehouses },
        {
          key: "posTerminals",
          count: posTerminals + posTerminalWarehouses + posSuspendedCartLines,
        },
        {
          key: "salesChannels",
          count:
            salesChannelFulfillmentLocations + salesChannelInventoryAllocations,
        },
        { key: "promotions", count: promotionScopes + promotionRewards },
        {
          key: "rbacPoliciesAndScopes",
          count: assignmentScopes + userPermissionOverrides + approvalPolicies,
        },
      ]),
      buildCategory("topology_config", [
        { key: "zones", count: warehouseZones },
        { key: "locations", count: warehouseLocations },
        { key: "addresses", count: warehouseAddresses },
        { key: "storageConditions", count: warehouseStorageConditions },
        { key: "serviceBranches", count: warehouseServiceBranches },
        {
          key: "itemPoliciesAndConstraints",
          count:
            inventoryItemWarehouseSettings +
            inventoryReorderPolicies +
            inventoryReorderPolicyHistory +
            inventoryItemStorageConstraints,
        },
      ]),
    ];

    const totalReferences = categories.reduce((sum, cat) => sum + cat.count, 0);

    return {
      warehouseId: wid.toString(),
      isUsed: totalReferences > 0,
      totalReferences,
      categories,
    };
  }

  /**
   * Fetch full warehouse details + live usage breakdown (supports historical/deleted reads by ID)
   */
  static async getWarehouseById(
    warehouseId: bigint | string,
  ): Promise<WarehouseDetailDTO> {
    const wid = BigInt(warehouseId);
    const [warehouse, usage] = await Promise.all([
      prisma.warehouse.findUnique({
        where: { id: wid },
        include: {
          branch: true,
          warehouseType: true,
          warehouseStatus: true,
          deletedByEmployee: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      }),
      this.getWarehouseUsage(wid),
    ]);

    if (!warehouse) {
      throw new Error(`Warehouse ID ${warehouseId} not found`);
    }

    const base = mapWarehouseToListDTO(warehouse);
    const deletedByEmployeeName = warehouse.deletedByEmployee
      ? `${warehouse.deletedByEmployee.firstName} ${warehouse.deletedByEmployee.lastName}`.trim()
      : null;

    return {
      ...base,
      deletedAt: warehouse.deletedAt ? warehouse.deletedAt.toISOString() : null,
      deletedByEmployeeId: warehouse.deletedByEmployeeId
        ? warehouse.deletedByEmployeeId.toString()
        : null,
      deletedByEmployeeName,
      usage,
    };
  }

  /**
   * Update warehouse fields with usage-aware branch locking and active code uniqueness
   */
  static async updateWarehouse(input: UpdateWarehouseInput) {
    const existing = await prisma.warehouse.findUnique({
      where: { id: input.warehouseId },
      include: { warehouseStatus: true },
    });

    if (!existing) {
      throw new Error(`Warehouse ID ${input.warehouseId} not found`);
    }
    if (
      existing.deletedAt !== null ||
      existing.warehouseStatus?.code === DELETED_WAREHOUSE_STATUS_CODE
    ) {
      throw new Error("Cannot edit a deleted warehouse");
    }

    const normalizedCode = input.warehouseCode.trim().toUpperCase();
    const [branch, warehouseType, warehouseStatus, usage, duplicateActive] =
      await Promise.all([
        prisma.branch.findUnique({ where: { id: input.branchId } }),
        prisma.warehouseType.findUnique({
          where: { id: input.warehouseTypeId },
        }),
        prisma.warehouseStatus.findUnique({
          where: { id: input.warehouseStatusId },
        }),
        this.getWarehouseUsage(input.warehouseId),
        prisma.warehouse.findFirst({
          where: {
            branchId: input.branchId,
            warehouseCode: normalizedCode,
            deletedAt: null,
            id: { not: existing.id },
          },
          select: { id: true },
        }),
      ]);

    if (!branch || !branch.isActive) {
      throw new Error(`Branch ID ${input.branchId} is invalid or inactive`);
    }
    if (!warehouseType || !warehouseType.isActive) {
      throw new Error(
        `Warehouse type ID ${input.warehouseTypeId} is invalid or inactive`,
      );
    }
    if (!warehouseStatus) {
      throw new Error(
        `Warehouse status ID ${input.warehouseStatusId} not found`,
      );
    }
    if (warehouseStatus.code === DELETED_WAREHOUSE_STATUS_CODE) {
      throw new Error(
        "Cannot set warehouse status to DELETED via Edit. Use the Delete workflow instead.",
      );
    }
    if (usage.isUsed && input.branchId !== existing.branchId) {
      throw new Error(
        "WAREHOUSE_BRANCH_LOCKED: Operating branch cannot be changed because this warehouse already has recorded usage.",
      );
    }
    if (duplicateActive) {
      throw new Error(
        `Warehouse code '${normalizedCode}' already exists in this branch`,
      );
    }

    const after = await prisma.warehouse.update({
      where: { id: existing.id },
      data: {
        branchId: input.branchId,
        warehouseTypeId: input.warehouseTypeId,
        warehouseStatusId: input.warehouseStatusId,
        warehouseCode: normalizedCode,
        name: input.name.trim(),
        description: input.description ? input.description.trim() : null,
        allowNegativeStock: input.allowNegativeStock ?? false,
        isCentral: input.isCentral ?? false,
      },
      include: {
        branch: true,
        warehouseType: true,
        warehouseStatus: true,
      },
    });

    return { before: existing, after };
  }

  /**
   * Update warehouse operational status (blocks system DELETED status)
   */
  static async updateWarehouseStatus(input: UpdateWarehouseStatusInput) {
    const [existing, status] = await Promise.all([
      prisma.warehouse.findUnique({
        where: { id: input.warehouseId },
        include: { warehouseStatus: true },
      }),
      prisma.warehouseStatus.findUnique({
        where: { id: input.warehouseStatusId },
      }),
    ]);

    if (!existing) {
      throw new Error(`Warehouse ID ${input.warehouseId} not found`);
    }
    if (
      existing.deletedAt !== null ||
      existing.warehouseStatus?.code === DELETED_WAREHOUSE_STATUS_CODE
    ) {
      throw new Error("Cannot change status of a deleted warehouse");
    }
    if (!status) {
      throw new Error(
        `Warehouse status ID ${input.warehouseStatusId} not found`,
      );
    }
    if (status.code === DELETED_WAREHOUSE_STATUS_CODE) {
      throw new Error(
        "Cannot set warehouse status to DELETED directly. Use softDeleteWarehouse instead.",
      );
    }
    if (!status.isActive && status.code !== "CLOSED") {
      throw new Error(
        `Warehouse status ID ${input.warehouseStatusId} is inactive`,
      );
    }

    return prisma.warehouse.update({
      where: { id: input.warehouseId },
      data: { warehouseStatusId: input.warehouseStatusId },
    });
  }

  /**
   * Guarded soft-delete: checks all ERP references atomically and transitions status to DELETED
   */
  static async softDeleteWarehouse(
    warehouseId: bigint | string,
    actorEmployeeId?: bigint | string | null,
  ) {
    const wid = BigInt(warehouseId);
    const empId = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.warehouse.findUnique({
        where: { id: wid },
        include: { warehouseStatus: true },
      });

      if (!existing) {
        throw new Error(`Warehouse ID ${warehouseId} not found`);
      }
      if (
        existing.deletedAt !== null ||
        existing.warehouseStatus?.code === DELETED_WAREHOUSE_STATUS_CODE
      ) {
        throw new Error("Warehouse is already deleted");
      }

      const deletedStatus = await tx.warehouseStatus.findUnique({
        where: { code: DELETED_WAREHOUSE_STATUS_CODE },
      });
      if (!deletedStatus) {
        throw new Error(
          "System warehouse status DELETED is not configured in warehouse_statuses",
        );
      }

      const usage = await this.getWarehouseUsage(
        wid,
        tx as unknown as PrismaLike,
      );
      if (usage.isUsed) {
        throw new Error(
          `WAREHOUSE_IN_USE: Cannot delete warehouse '${existing.warehouseCode}' because it is referenced by ${usage.totalReferences} record(s).`,
        );
      }

      const after = await tx.warehouse.update({
        where: { id: wid },
        data: {
          warehouseStatusId: deletedStatus.id,
          deletedAt: new Date(),
          deletedByEmployeeId: empId,
        },
        include: {
          branch: true,
          warehouseType: true,
          warehouseStatus: true,
        },
      });

      return { before: existing, after, usage };
    });
  }

  /**
   * Create functional zone within warehouse
   */
  static async createWarehouseZone(input: CreateWarehouseZoneInput) {
    const warehouse = await prisma.warehouse.findFirst({
      where: {
        id: input.warehouseId,
        ...ACTIVE_NON_DELETED_WAREHOUSE_WHERE,
      },
    });
    if (!warehouse) {
      throw new Error(`Warehouse ID ${input.warehouseId} not found or deleted`);
    }

    return prisma.warehouseZone.create({
      data: {
        warehouseId: input.warehouseId,
        zoneTypeId: input.zoneTypeId,
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * Create hierarchical warehouse location with boundary verification
   */
  static async createWarehouseLocation(input: CreateWarehouseLocationInput) {
    if (input.parentLocationId) {
      const parent = await prisma.warehouseLocation.findUnique({
        where: { id: input.parentLocationId },
      });
      if (!parent) {
        throw new Error(
          `Parent location ID ${input.parentLocationId} not found`,
        );
      }
      if (parent.warehouseId !== input.warehouseId) {
        throw new Error(
          "Parent location must belong to the identical warehouse",
        );
      }
    }

    if (input.zoneId) {
      const zone = await prisma.warehouseZone.findUnique({
        where: { id: input.zoneId },
      });
      if (!zone) {
        throw new Error(`Warehouse zone ID ${input.zoneId} not found`);
      }
      if (zone.warehouseId !== input.warehouseId) {
        throw new Error("Zone must belong to the identical warehouse");
      }
    }

    return prisma.warehouseLocation.create({
      data: {
        warehouseId: input.warehouseId,
        zoneId: input.zoneId,
        parentLocationId: input.parentLocationId,
        locationTypeId: input.locationTypeId,
        locationCode: input.locationCode,
        name: input.name,
        maxWeight: input.maxWeight != null ? input.maxWeight.toString() : null,
        maxVolume: input.maxVolume != null ? input.maxVolume.toString() : null,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * Retrieve location hierarchy tree for a warehouse
   */
  static async getLocationTree(
    warehouseId: bigint | string,
    zoneId?: bigint | string,
  ): Promise<WarehouseLocationTreeNode[]> {
    const whereClause: { warehouseId: bigint; zoneId?: bigint } = {
      warehouseId: BigInt(warehouseId),
    };
    if (zoneId) {
      whereClause.zoneId = BigInt(zoneId);
    }

    const locations = await prisma.warehouseLocation.findMany({
      where: whereClause,
      orderBy: { locationCode: "asc" },
    });

    const locMap = new Map<string, WarehouseLocationTreeNode>();
    const rootNodes: WarehouseLocationTreeNode[] = [];

    for (const loc of locations) {
      locMap.set(loc.id.toString(), {
        id: loc.id.toString(),
        warehouseId: loc.warehouseId.toString(),
        zoneId: loc.zoneId?.toString() ?? null,
        parentLocationId: loc.parentLocationId?.toString() ?? null,
        locationTypeId: loc.locationTypeId,
        locationCode: loc.locationCode,
        name: loc.name,
        maxWeight: loc.maxWeight ? Number(loc.maxWeight) : null,
        maxVolume: loc.maxVolume ? Number(loc.maxVolume) : null,
        isActive: loc.isActive,
        createdAt: loc.createdAt.toISOString(),
        updatedAt: loc.updatedAt.toISOString(),
        children: [],
      });
    }

    for (const node of locMap.values()) {
      if (node.parentLocationId && locMap.has(node.parentLocationId)) {
        locMap.get(node.parentLocationId)!.children.push(node);
      } else {
        rootNodes.push(node);
      }
    }

    return rootNodes;
  }

  /**
   * Configure warehouse storage condition limits
   */
  static async configureStorageCondition(
    input: ConfigureStorageConditionInput,
  ) {
    return prisma.warehouseStorageCondition.upsert({
      where: {
        warehouseId_storageConditionId: {
          warehouseId: input.warehouseId,
          storageConditionId: input.storageConditionId,
        },
      },
      update: {
        minTemperature:
          input.minTemperature != null ? input.minTemperature.toString() : null,
        maxTemperature:
          input.maxTemperature != null ? input.maxTemperature.toString() : null,
        minHumidity:
          input.minHumidity != null ? input.minHumidity.toString() : null,
        maxHumidity:
          input.maxHumidity != null ? input.maxHumidity.toString() : null,
        notes: input.notes,
      },
      create: {
        warehouseId: input.warehouseId,
        storageConditionId: input.storageConditionId,
        minTemperature:
          input.minTemperature != null ? input.minTemperature.toString() : null,
        maxTemperature:
          input.maxTemperature != null ? input.maxTemperature.toString() : null,
        minHumidity:
          input.minHumidity != null ? input.minHumidity.toString() : null,
        maxHumidity:
          input.maxHumidity != null ? input.maxHumidity.toString() : null,
        notes: input.notes,
      },
    });
  }

  /**
   * List Warehouse Types
   */
  static async listWarehouseTypes(isActive?: boolean) {
    return prisma.warehouseType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: "asc" },
    });
  }

  static async createWarehouseType(input: {
    code: string;
    name: string;
    description?: string | null;
    isActive?: boolean;
  }) {
    return prisma.warehouseType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * List Warehouse Statuses (excludes system DELETED status by default)
   */
  static async listWarehouseStatuses(includeSystemDeleted = false) {
    return prisma.warehouseStatus.findMany({
      where: includeSystemDeleted
        ? undefined
        : {
            code: { not: DELETED_WAREHOUSE_STATUS_CODE },
          },
      orderBy: { id: "asc" },
    });
  }

  static async createWarehouseStatus(input: {
    code: string;
    name: string;
    isActive?: boolean;
  }) {
    return prisma.warehouseStatus.create({
      data: {
        code: input.code,
        name: input.name,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * List active/non-deleted Warehouses with branch, type, status, and optional RBAC scope filtering
   */
  static async listWarehouses(
    branchIdOrOptions?: string | bigint | ListWarehousesOptions,
  ): Promise<WarehouseListItemDTO[]> {
    const options: ListWarehousesOptions =
      typeof branchIdOrOptions === "object" && branchIdOrOptions !== null
        ? branchIdOrOptions
        : { branchId: branchIdOrOptions };

    const { branchId, scope } = options;

    if (scope && !scope.isUnrestricted) {
      if (
        scope.allowedBranchIds.length === 0 &&
        scope.allowedWarehouseIds.length === 0
      ) {
        return [];
      }
    }

    const andFilters: any[] = [ACTIVE_NON_DELETED_WAREHOUSE_WHERE];

    if (branchId) {
      andFilters.push({ branchId: BigInt(branchId) });
    }

    if (scope && !scope.isUnrestricted) {
      const scopeOr: any[] = [];
      if (scope.allowedBranchIds.length > 0) {
        scopeOr.push({ branchId: { in: scope.allowedBranchIds } });
      }
      if (scope.allowedWarehouseIds.length > 0) {
        scopeOr.push({ id: { in: scope.allowedWarehouseIds } });
      }
      andFilters.push({ OR: scopeOr });

      if (scope.deniedBranchIds && scope.deniedBranchIds.length > 0) {
        andFilters.push({ branchId: { notIn: scope.deniedBranchIds } });
      }
      if (scope.deniedWarehouseIds && scope.deniedWarehouseIds.length > 0) {
        andFilters.push({ id: { notIn: scope.deniedWarehouseIds } });
      }
    }

    const warehouses = await prisma.warehouse.findMany({
      where: { AND: andFilters },
      include: {
        branch: true,
        warehouseType: true,
        warehouseStatus: true,
      },
      orderBy: { name: "asc" },
    });

    return warehouses.map(mapWarehouseToListDTO);
  }

  /**
   * List Zone Types
   */
  static async listZoneTypes(isActive?: boolean) {
    return prisma.warehouseZoneType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: "asc" },
    });
  }

  static async createZoneType(input: {
    code: string;
    name: string;
    description?: string | null;
    isActive?: boolean;
  }) {
    return prisma.warehouseZoneType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * List Zones
   */
  static async listZones(warehouseId?: string | bigint) {
    const zones = await prisma.warehouseZone.findMany({
      where: warehouseId ? { warehouseId: BigInt(warehouseId) } : undefined,
      include: {
        warehouse: true,
        zoneType: true,
      },
      orderBy: { name: "asc" },
    });

    return zones.map((z) => ({
      id: z.id.toString(),
      warehouseId: z.warehouseId.toString(),
      warehouseName: z.warehouse?.name ?? "Warehouse",
      zoneTypeId: z.zoneTypeId,
      zoneTypeName: z.zoneType?.name ?? "Zone Type",
      code: z.code,
      name: z.name,
      description: z.description,
      isActive: z.isActive,
      createdAt: z.createdAt.toISOString(),
      updatedAt: z.updatedAt.toISOString(),
    }));
  }

  /**
   * List Location Types
   */
  static async listLocationTypes(isActive?: boolean) {
    return prisma.locationType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: "asc" },
    });
  }

  static async createLocationType(input: {
    code: string;
    name: string;
    description?: string | null;
    isActive?: boolean;
  }) {
    return prisma.locationType.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * List Storage Locations
   */
  static async listLocations(warehouseId?: string | bigint) {
    const locations = await prisma.warehouseLocation.findMany({
      where: warehouseId ? { warehouseId: BigInt(warehouseId) } : undefined,
      include: {
        warehouse: true,
        zone: true,
        locationType: true,
        parentLocation: true,
      },
      orderBy: { locationCode: "asc" },
    });

    return locations.map((loc: any) => ({
      id: loc.id.toString(),
      warehouseId: loc.warehouseId.toString(),
      warehouseName: loc.warehouse?.name ?? "Warehouse",
      zoneId: loc.zoneId?.toString() ?? null,
      zoneName: loc.zone?.name ?? null,
      parentLocationId: loc.parentLocationId?.toString() ?? null,
      parentLocationCode: loc.parentLocation?.locationCode ?? null,
      locationTypeId: loc.locationTypeId,
      locationTypeName: loc.locationType?.name ?? "Location Type",
      locationCode: loc.locationCode,
      name: loc.name,
      maxWeight: loc.maxWeight ? Number(loc.maxWeight) : null,
      maxVolume: loc.maxVolume ? Number(loc.maxVolume) : null,
      isActive: loc.isActive,
      createdAt: loc.createdAt.toISOString(),
      updatedAt: loc.updatedAt.toISOString(),
    }));
  }

  /**
   * List Storage Conditions
   */
  static async listStorageConditions(isActive?: boolean) {
    return prisma.storageCondition.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: "asc" },
    });
  }

  static async createStorageCondition(input: {
    code: string;
    name: string;
    description?: string | null;
    isActive?: boolean;
  }) {
    return prisma.storageCondition.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    });
  }

  /**
   * List Warehouse Storage Conditions
   */
  static async listWarehouseStorageConditions(warehouseId: string | bigint) {
    const wscs = await prisma.warehouseStorageCondition.findMany({
      where: { warehouseId: BigInt(warehouseId) },
      include: { storageCondition: true },
    });

    return wscs.map((wsc) => ({
      warehouseId: wsc.warehouseId.toString(),
      storageConditionId: wsc.storageConditionId,
      storageConditionCode: wsc.storageCondition.code,
      storageConditionName: wsc.storageCondition.name,
      minTemperature: wsc.minTemperature ? Number(wsc.minTemperature) : null,
      maxTemperature: wsc.maxTemperature ? Number(wsc.maxTemperature) : null,
      minHumidity: wsc.minHumidity ? Number(wsc.minHumidity) : null,
      maxHumidity: wsc.maxHumidity ? Number(wsc.maxHumidity) : null,
      notes: wsc.notes,
    }));
  }
}

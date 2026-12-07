/**
 * Multi-Package Packing Operations Service
 * Tracks container weights, physical dimensions, barcode labels, and post-dispatch seal locks
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/services/fulfillment-packing.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import Decimal from 'decimal.js';
import {
  CreatePackageSchema,
  UpdatePackageDimensionsSchema,
  CompletePackingSchema,
  type CreatePackageRequest,
  type UpdatePackageDimensionsRequest,
  type CompletePackingRequest,
} from '../schemas/packing-operations.schema';
import type { PackageDTO } from '../types/fulfillment.types';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { fulfillmentAuditService } from './fulfillment-audit.service';
import { fulfillmentSettingsService } from './fulfillment-settings.service';
import { getPackableQuantity } from '../utils/fulfillment-math';

export class FulfillmentPackingService {
  /**
   * Creates a shipping package, packing line items, weights, and barcode label
   */
  async createPackage(
    input: CreatePackageRequest,
    actorEmployeeId?: string | bigint
  ): Promise<PackageDTO> {
    const validated = CreatePackageSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        lines: true,
        packages: true,
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    if (fulfillment.status === 'RESERVED') {
      throw new Error(
        `Cannot pack fulfillment in '${fulfillment.status}' status. Complete picking first.`
      );
    }

    if (
      fulfillment.status !== 'PICKED' &&
      fulfillment.status !== 'QUALITY_PASSED' &&
      fulfillment.status !== 'PACKING'
    ) {
      throw new Error(`Cannot pack fulfillment in '${fulfillment.status}' status.`);
    }

    if (fulfillment.status === 'PICKED') {
      const settings = await fulfillmentSettingsService.resolveEffectiveSettings(
        validated.companyId,
        fulfillment.branchId.toString(),
        fulfillment.warehouseId.toString()
      );
      if (settings.requireQualityInspection) {
        throw new Error(
          `Quality inspection is required before packing fulfillment #${fulfillment.fulfillmentNumber}.`
        );
      }
    }

    // Generate package number and barcode
    const packageNumber = await documentSequenceService.nextNumber({
      companyId: companyIdBigInt,
      branchId: fulfillment.branchId,
      documentType: 'PACKAGE',
    });
    const packageBarcode = `PKG-${fulfillment.fulfillmentNumber}-${packageNumber}`;

    return await prisma.$transaction(async (tx) => {
      // 1. Validate items and update packed quantities
      const itemCreates = [];

      for (const itemInput of validated.items) {
        const line = fulfillment.lines.find(
          (l) => l.id.toString() === itemInput.fulfillmentLineId
        );
        if (!line) {
          throw new Error(`Fulfillment line #${itemInput.fulfillmentLineId} not found.`);
        }

        const packedQty = new Decimal(itemInput.packedQuantity);
        const existingPacked = new Decimal(line.packedQuantity);
        const packableQty = getPackableQuantity(line);

        if (packableQty.lte(0)) {
          throw new Error(
            `Line #${itemInput.fulfillmentLineId} has no picked or accepted quantity available to pack.`
          );
        }

        if (existingPacked.add(packedQty).gt(packableQty)) {
          throw new Error(
            `Total packed quantity (${existingPacked.add(packedQty)}) cannot exceed picked/accepted quantity (${packableQty}).`
          );
        }

        // Update FulfillmentLineItem packed quantity
        await tx.fulfillmentLineItem.update({
          where: { id: line.id },
          data: {
            packedQuantity: existingPacked.add(packedQty).toFixed(4),
          },
        });

        itemCreates.push({
          fulfillmentLineId: line.id,
          inventoryItemId: line.inventoryItemId,
          packedQuantity: packedQty.toFixed(4),
          unitOfMeasureId: line.unitOfMeasureId,
        });
      }

      // 2. Create Package record
      const pkg = await tx.package.create({
        data: {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillmentIdBigInt,
          packageNumber,
          packageBarcode,
          packageType: validated.packageType,
          grossWeightKg: validated.grossWeightKg ? new Decimal(validated.grossWeightKg).toFixed(3) : null,
          netWeightKg: validated.netWeightKg ? new Decimal(validated.netWeightKg).toFixed(3) : null,
          lengthCm: validated.lengthCm ? new Decimal(validated.lengthCm).toFixed(2) : null,
          widthCm: validated.widthCm ? new Decimal(validated.widthCm).toFixed(2) : null,
          heightCm: validated.heightCm ? new Decimal(validated.heightCm).toFixed(2) : null,
          isLocked: false,
          packedByEmployeeId: actorEmployeeId ? BigInt(actorEmployeeId) : null,
          notes: validated.notes ?? null,
          items: {
            create: itemCreates,
          },
        },
        include: {
          items: {
            include: {
              inventoryItem: { select: { inventoryCode: true } },
              unitOfMeasure: { select: { name: true } },
            },
          },
          packedByEmployee: { select: { firstName: true, lastName: true } },
        },
      });

      // Update fulfillment status to PACKING
      if (fulfillment.status !== 'PACKING') {
        await tx.fulfillment.update({
          where: { id: fulfillment.id },
          data: { status: 'PACKING' },
        });

        await fulfillmentAuditService.logFulfillmentStatusChange(
          {
            companyId: companyIdBigInt,
            fulfillmentId: fulfillment.id,
            previousStatus: fulfillment.status,
            newStatus: 'PACKING',
            changedByEmployeeId: actorEmployeeId,
            operationType: 'START_PACKING',
            reason: `First package #${packageNumber} created`,
          },
          tx
        );
      }

      return this.mapToDto(pkg);
    });
  }

  /**
   * Updates package dimensions and physical weights
   */
  async updateDimensions(
    input: UpdatePackageDimensionsRequest
  ): Promise<PackageDTO> {
    const validated = UpdatePackageDimensionsSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const packageIdBigInt = BigInt(validated.packageId);

    const existingPkg = await prisma.package.findFirst({
      where: {
        id: packageIdBigInt,
        companyId: companyIdBigInt,
      },
    });

    if (!existingPkg) {
      throw new Error(`Package #${validated.packageId} not found.`);
    }

    if (existingPkg.isLocked) {
      throw new Error(`Package #${existingPkg.packageNumber} is locked and cannot be edited.`);
    }

    const updated = await prisma.package.update({
      where: { id: packageIdBigInt },
      data: {
        grossWeightKg: validated.grossWeightKg != null ? new Decimal(validated.grossWeightKg).toFixed(3) : undefined,
        netWeightKg: validated.netWeightKg != null ? new Decimal(validated.netWeightKg).toFixed(3) : undefined,
        lengthCm: validated.lengthCm != null ? new Decimal(validated.lengthCm).toFixed(2) : undefined,
        widthCm: validated.widthCm != null ? new Decimal(validated.widthCm).toFixed(2) : undefined,
        heightCm: validated.heightCm != null ? new Decimal(validated.heightCm).toFixed(2) : undefined,
        notes: validated.notes ?? existingPkg.notes,
      },
      include: {
        items: {
          include: {
            inventoryItem: { select: { inventoryCode: true } },
            unitOfMeasure: { select: { name: true } },
          },
        },
        packedByEmployee: { select: { firstName: true, lastName: true } },
      },
    });

    return this.mapToDto(updated);
  }

  /**
   * Completes packing for a fulfillment order
   */
  async completePacking(
    input: CompletePackingRequest,
    actorEmployeeId?: string | bigint
  ): Promise<void> {
    const validated = CompletePackingSchema.parse(input);
    const companyIdBigInt = BigInt(validated.companyId);
    const fulfillmentIdBigInt = BigInt(validated.fulfillmentId);

    const fulfillment = await prisma.fulfillment.findFirst({
      where: {
        id: fulfillmentIdBigInt,
        companyId: companyIdBigInt,
      },
      include: {
        packages: true,
      },
    });

    if (!fulfillment) {
      throw new Error(`Fulfillment #${validated.fulfillmentId} not found.`);
    }

    if (fulfillment.packages.length === 0) {
      throw new Error(`Fulfillment #${fulfillment.fulfillmentNumber} has no packages. Cannot complete packing.`);
    }

    await prisma.$transaction(async (tx) => {
      // Seal packages if requested
      if (validated.sealPackages) {
        await tx.package.updateMany({
          where: { fulfillmentId: fulfillmentIdBigInt },
          data: { isLocked: true },
        });
      }

      await tx.fulfillment.update({
        where: { id: fulfillment.id },
        data: {
          status: 'PACKED',
          packedAt: new Date(),
        },
      });

      await fulfillmentAuditService.logFulfillmentStatusChange(
        {
          companyId: companyIdBigInt,
          fulfillmentId: fulfillment.id,
          previousStatus: fulfillment.status,
          newStatus: 'PACKED',
          changedByEmployeeId: actorEmployeeId,
          operationType: 'COMPLETE_PACKING',
          reason: `Packing completed across ${fulfillment.packages.length} package(s)`,
        },
        tx
      );
    });
  }

  /**
   * Locks all packages linked to a shipment post-dispatch to prevent tampering
   */
  async lockPackagesPostDispatch(shipmentId: string | bigint): Promise<void> {
    await prisma.package.updateMany({
      where: { shipmentId: BigInt(shipmentId) },
      data: { isLocked: true },
    });
  }

  private mapToDto(pkg: any): PackageDTO {
    return {
      id: pkg.id.toString(),
      packageNumber: pkg.packageNumber,
      packageBarcode: pkg.packageBarcode,
      packageType: pkg.packageType,
      grossWeightKg: pkg.grossWeightKg ? Number(pkg.grossWeightKg) : null,
      netWeightKg: pkg.netWeightKg ? Number(pkg.netWeightKg) : null,
      lengthCm: pkg.lengthCm ? Number(pkg.lengthCm) : null,
      widthCm: pkg.widthCm ? Number(pkg.widthCm) : null,
      heightCm: pkg.heightCm ? Number(pkg.heightCm) : null,
      isLocked: pkg.isLocked,
      packedByEmployeeName: pkg.packedByEmployee
        ? `${pkg.packedByEmployee.firstName} ${pkg.packedByEmployee.lastName}`
        : null,
      packedAt: pkg.packedAt.toISOString(),
      notes: pkg.notes,
      items: (pkg.items ?? []).map((i: any) => ({
        id: i.id.toString(),
        fulfillmentLineId: i.fulfillmentLineId.toString(),
        productName: i.inventoryItem?.inventoryCode ?? '',
        sku: i.inventoryItem?.inventoryCode ?? '',
        packedQuantity: Number(i.packedQuantity),
        unitOfMeasureName: i.unitOfMeasure?.name ?? '',
      })),
    };
  }
}

export const fulfillmentPackingService = new FulfillmentPackingService();

/**
 * Fulfillment Configuration Settings Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T071
 * @module modules/fulfillment/services/fulfillment-settings.service
 */

import { prisma } from '@/lib/db/prisma';
import {
  UpdateFulfillmentSettingsSchema,
  UpdateFulfillmentSettingsRequest,
} from '../schemas/fulfillment-settings.schema';

export class FulfillmentSettingsService {
  /**
   * Retrieves specific or default configuration record
   */
  async getSettings(companyId: string, branchId?: string | null, warehouseId?: string | null) {
    const companyIdBig = BigInt(companyId);
    const branchIdBig = branchId ? BigInt(branchId) : null;
    const warehouseIdBig = warehouseId ? BigInt(warehouseId) : null;

    const config = await prisma.fulfillmentConfiguration.findFirst({
      where: {
        companyId: companyIdBig,
        branchId: branchIdBig,
        warehouseId: warehouseIdBig,
      },
    });

    if (config) {
      return config;
    }

    // Return company-level default or virtual fallback
    return await this.resolveEffectiveSettings(companyId, branchId, warehouseId);
  }

  /**
   * Resolves effective settings with fallback hierarchy: Warehouse -> Branch -> Company
   */
  async resolveEffectiveSettings(
    companyId: string,
    branchId?: string | null,
    warehouseId?: string | null
  ) {
    const companyIdBig = BigInt(companyId);
    const branchIdBig = branchId ? BigInt(branchId) : null;
    const warehouseIdBig = warehouseId ? BigInt(warehouseId) : null;

    if (typeof prisma.fulfillmentConfiguration?.findFirst === 'function') {
      // 1. Warehouse level
      if (warehouseIdBig) {
        const whConfig = await prisma.fulfillmentConfiguration.findFirst({
          where: { companyId: companyIdBig, warehouseId: warehouseIdBig },
        });
        if (whConfig) return whConfig;
      }

      // 2. Branch level
      if (branchIdBig) {
        const branchConfig = await prisma.fulfillmentConfiguration.findFirst({
          where: { companyId: companyIdBig, branchId: branchIdBig, warehouseId: null },
        });
        if (branchConfig) return branchConfig;
      }

      // 3. Company level
      const companyConfig = await prisma.fulfillmentConfiguration.findFirst({
        where: { companyId: companyIdBig, branchId: null, warehouseId: null },
      });
      if (companyConfig) return companyConfig;
    }

    // 4. In-memory defaults if no configuration exists yet
    return {
      id: 0n,
      companyId: companyIdBig,
      branchId: null,
      warehouseId: null,
      allowPartialFulfillment: true,
      autoAllocateOnConfirmation: true,
      requireQualityInspection: false,
      requireMultiPackagePacking: false,
      requireDeliveryReview: false,
      podRequireRecipientName: true,
      podRequireSignature: false,
      podRequirePhoto: false,
      podRequireOtp: false,
      podAllowManualConfirmation: true,
      fleetbaseEnabled: false,
      fleetbaseAutoDispatch: false,
      fleetbaseHost: null,
      allocationPrecedence: ['PRIMARY_WAREHOUSE', 'BRANCH_ATTACHED', 'CENTRAL_WAREHOUSE'],
    };
  }

  /**
   * Updates or creates configuration record for company/branch/warehouse
   */
  async updateSettings(input: UpdateFulfillmentSettingsRequest) {
    const validated = UpdateFulfillmentSettingsSchema.parse(input);
    const companyIdBig = BigInt(validated.companyId);
    const branchIdBig = validated.branchId ? BigInt(validated.branchId) : null;
    const warehouseIdBig = validated.warehouseId ? BigInt(validated.warehouseId) : null;

    const existing = await prisma.fulfillmentConfiguration.findFirst({
      where: {
        companyId: companyIdBig,
        branchId: branchIdBig,
        warehouseId: warehouseIdBig,
      },
    });

    const dataPayload = {
      allowPartialFulfillment: validated.allowPartialFulfillment,
      autoAllocateOnConfirmation: validated.autoAllocateOnConfirmation,
      requireQualityInspection: validated.requireQualityInspection,
      requireMultiPackagePacking: validated.requireMultiPackagePacking,
      requireDeliveryReview: validated.requireDeliveryReview,
      podRequireRecipientName: validated.podRequireRecipientName,
      podRequireSignature: validated.podRequireSignature,
      podRequirePhoto: validated.podRequirePhoto,
      podRequireOtp: validated.podRequireOtp,
      podAllowManualConfirmation: validated.podAllowManualConfirmation,
      fleetbaseEnabled: validated.fleetbaseEnabled,
      fleetbaseAutoDispatch: validated.fleetbaseAutoDispatch,
      fleetbaseHost: validated.fleetbaseHost,
      allocationPrecedence: validated.allocationPrecedence ?? undefined,
    };

    if (existing) {
      return await prisma.fulfillmentConfiguration.update({
        where: { id: existing.id },
        data: dataPayload,
      });
    }

    return await prisma.fulfillmentConfiguration.create({
      data: {
        companyId: companyIdBig,
        branchId: branchIdBig,
        warehouseId: warehouseIdBig,
        ...dataPayload,
      },
    });
  }
}

export const fulfillmentSettingsService = new FulfillmentSettingsService();

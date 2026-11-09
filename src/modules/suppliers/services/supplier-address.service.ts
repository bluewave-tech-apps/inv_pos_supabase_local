/**
 * Supplier Address Service
 * Feature: 009-supplier-management (US2: T026)
 * Manages categorized supplier locations and type-scoped default address resolution.
 * @module modules/suppliers/services/supplier-address.service
 */

import { prisma } from '@/lib/db/prisma';
import type {
  SupplierAddressDTO,
  CreateSupplierAddressRequest,
  UpdateSupplierAddressRequest,
} from '../types/supplier.types';
import {
  CreateSupplierAddressRequestSchema,
  UpdateSupplierAddressRequestSchema,
} from '../schemas/supplier-address.schema';

export class SupplierAddressService {
  /**
   * Create a new categorized address for a supplier
   */
  async createAddress(request: CreateSupplierAddressRequest): Promise<SupplierAddressDTO> {
    const validated = CreateSupplierAddressRequestSchema.parse(request);
    const supplierId = BigInt(validated.supplierId);

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
    });
    if (!supplier) {
      throw new Error('Supplier not found');
    }

    const created = await prisma.$transaction(async (tx) => {
      // 1. If this address is default, clear default on other addresses of the same type
      if (validated.isDefault) {
        await tx.supplierAddress.updateMany({
          where: {
            supplierId,
            type: validated.type,
            isDefault: true,
          },
          data: { isDefault: false },
        });
      }

      // 2. Create the address record
      return await tx.supplierAddress.create({
        data: {
          supplierId,
          type: validated.type,
          addressLine1: validated.addressLine1,
          addressLine2: validated.addressLine2 ?? null,
          city: validated.city,
          stateRegion: validated.stateRegion ?? null,
          postalCode: validated.postalCode ?? null,
          countryId: validated.countryId,
          isDefault: validated.isDefault ?? false,
        },
        include: {
          country: true,
        },
      });
    });

    return this.mapToDTO(created);
  }

  /**
   * Update an existing address
   */
  async updateAddress(request: UpdateSupplierAddressRequest): Promise<SupplierAddressDTO> {
    const validated = UpdateSupplierAddressRequestSchema.parse(request);
    const id = BigInt(validated.id);

    const existing = await prisma.supplierAddress.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new Error('Supplier address not found');
    }

    const targetType = validated.type || existing.type;

    const updated = await prisma.$transaction(async (tx) => {
      // If setting default, clear other addresses of this type
      if (validated.isDefault === true) {
        await tx.supplierAddress.updateMany({
          where: {
            supplierId: existing.supplierId,
            type: targetType,
            id: { not: id },
            isDefault: true,
          },
          data: { isDefault: false },
        });
      }

      const data: any = {};
      if (validated.type !== undefined) data.type = validated.type;
      if (validated.addressLine1 !== undefined) data.addressLine1 = validated.addressLine1;
      if (validated.addressLine2 !== undefined) data.addressLine2 = validated.addressLine2;
      if (validated.city !== undefined) data.city = validated.city;
      if (validated.stateRegion !== undefined) data.stateRegion = validated.stateRegion;
      if (validated.postalCode !== undefined) data.postalCode = validated.postalCode;
      if (validated.countryId !== undefined) data.countryId = validated.countryId;
      if (validated.isDefault !== undefined) data.isDefault = validated.isDefault;

      return await tx.supplierAddress.update({
        where: { id },
        data,
        include: { country: true },
      });
    });

    return this.mapToDTO(updated);
  }

  /**
   * Get address by ID
   */
  async getAddressById(id: string): Promise<SupplierAddressDTO | null> {
    const address = await prisma.supplierAddress.findUnique({
      where: { id: BigInt(id) },
      include: { country: true },
    });

    if (!address) return null;
    return this.mapToDTO(address);
  }

  /**
   * List all categorized addresses for a supplier
   */
  async listAddresses(supplierId: string): Promise<SupplierAddressDTO[]> {
    const addresses = await prisma.supplierAddress.findMany({
      where: { supplierId: BigInt(supplierId) },
      include: { country: true },
      orderBy: [{ isDefault: 'desc' }, { type: 'asc' }],
    });

    return addresses.map((a) => this.mapToDTO(a));
  }

  /**
   * Delete address
   */
  async deleteAddress(id: string): Promise<void> {
    await prisma.supplierAddress.delete({
      where: { id: BigInt(id) },
    });
  }

  private mapToDTO(a: any): SupplierAddressDTO {
    return {
      id: a.id.toString(),
      supplierId: a.supplierId.toString(),
      type: a.type as any,
      addressLine1: a.addressLine1,
      addressLine2: a.addressLine2 ?? null,
      city: a.city,
      stateRegion: a.stateRegion ?? null,
      postalCode: a.postalCode ?? null,
      countryId: a.countryId,
      countryName: a.country?.name,
      isDefault: a.isDefault,
      createdAt: a.createdAt.toISOString(),
    };
  }
}


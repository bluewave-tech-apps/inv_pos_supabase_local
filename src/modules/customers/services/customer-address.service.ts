/**
 * Customer Multi-Address Service with Immutable Snapshot Preservation
 * Feature: 018-customer-management (T046)
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  CustomerAddressInputSchema,
  SetDefaultAddressInputSchema,
  type CustomerAddressInput,
  type SetDefaultAddressInput,
} from '../schemas/customer.schema';
import type { CustomerAddressDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { CustomerDomainError } from './customer.service';

export class CustomerAddressService {
  private mapAddressDto(row: any): CustomerAddressDto {
    return {
      id: row.id.toString(),
      companyId: row.companyId.toString(),
      customerId: row.customerId.toString(),
      addressId: row.addressId.toString(),
      addressTypeId: row.addressTypeId,
      addressTypeCode: row.addressType?.code ?? 'OTHER',
      addressTypeName: row.addressType?.name ?? 'Other',
      label: row.label ?? null,
      countryId: row.address.countryId,
      countryName: row.address.country?.name ?? null,
      regionId: row.address.regionId ? row.address.regionId.toString() : null,
      regionName: row.address.region?.name ?? null,
      cityName: row.address.cityName ?? null,
      district: row.address.district ?? null,
      street: row.address.street ?? null,
      buildingNumber: row.address.buildingNumber ?? null,
      floorNumber: row.address.floorNumber ?? null,
      apartmentNumber: row.address.apartmentNumber ?? null,
      postalCode: row.address.postalCode ?? null,
      landmark: row.landmark ?? null,
      latitude: row.address.latitude !== null && row.address.latitude !== undefined
        ? Number(row.address.latitude)
        : null,
      longitude: row.address.longitude !== null && row.address.longitude !== undefined
        ? Number(row.address.longitude)
        : null,
      recipientName: row.recipientName ?? null,
      recipientPhone: row.recipientPhone ?? null,
      deliveryInstructions: row.deliveryInstructions ?? null,
      isDefaultBilling: row.isDefaultBilling,
      isDefaultShipping: row.isDefaultShipping,
      isActive: row.isActive,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async validateGeography(
    tx: Prisma.TransactionClient,
    countryId: number,
    regionId?: string | null
  ): Promise<bigint | null> {
    const country = await tx.country.findUnique({ where: { id: countryId } });
    if (!country) {
      throw new CustomerDomainError(`Country #${countryId} not found.`);
    }
    if (!regionId) return null;

    const regId = BigInt(regionId);
    const region = await tx.region.findUnique({ where: { id: regId } });
    if (!region) {
      throw new CustomerDomainError(`Region #${regionId} not found.`);
    }
    if (region.countryId !== countryId) {
      throw new CustomerDomainError(
        `Region #${regionId} belongs to country #${region.countryId}, not country #${countryId}.`
      );
    }
    return regId;
  }

  async listAddresses(
    companyId: string | bigint,
    customerId: string | bigint,
    includeArchived = false
  ): Promise<CustomerAddressDto[]> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));

    const rows = await prisma.customerAddress.findMany({
      where: {
        companyId: cid,
        customerId: custId,
        ...(includeArchived ? {} : { isActive: true, deletedAt: null }),
      },
      include: {
        addressType: true,
        address: {
          include: {
            country: { select: { name: true } },
            region: { select: { name: true } },
          },
        },
      },
      orderBy: [
        { isDefaultShipping: 'desc' },
        { isDefaultBilling: 'desc' },
        { id: 'asc' },
      ],
    });

    return rows.map((r) => this.mapAddressDto(r));
  }

  async addAddress(
    companyId: string | bigint,
    customerId: string | bigint,
    rawInput: CustomerAddressInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerAddressDto> {
    const input = CustomerAddressInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const cust = await tx.customer.findFirst({
        where: { id: custId, companyId: cid },
        select: { id: true, customerCode: true, customerType: true, status: true },
      });
      if (!cust) {
        throw new CustomerDomainError(`Customer #${customerId} not found.`, 'NOT_FOUND', 404);
      }

      const addrType = await tx.addressType.findUnique({
        where: { code: input.addressTypeCode },
      });
      if (!addrType) {
        throw new CustomerDomainError(`Address type ${input.addressTypeCode} not found.`);
      }

      const regionIdBig = await this.validateGeography(tx, input.countryId, input.regionId);

      if (input.isDefaultBilling) {
        await tx.customerAddress.updateMany({
          where: { companyId: cid, customerId: custId, isDefaultBilling: true },
          data: { isDefaultBilling: false },
        });
      }
      if (input.isDefaultShipping) {
        await tx.customerAddress.updateMany({
          where: { companyId: cid, customerId: custId, isDefaultShipping: true },
          data: { isDefaultShipping: false },
        });
      }

      const address = await tx.address.create({
        data: {
          countryId: input.countryId,
          regionId: regionIdBig,
          cityName: input.cityName?.trim() || null,
          district: input.district?.trim() || null,
          street: input.street?.trim() || null,
          buildingNumber: input.buildingNumber?.trim() || null,
          floorNumber: input.floorNumber?.trim() || null,
          apartmentNumber: input.apartmentNumber?.trim() || null,
          postalCode: input.postalCode?.trim() || null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
        },
      });

      const created = await tx.customerAddress.create({
        data: {
          companyId: cid,
          customerId: custId,
          addressId: address.id,
          addressTypeId: addrType.id,
          label: input.label?.trim() || null,
          recipientName: input.recipientName?.trim() || null,
          recipientPhone: input.recipientPhone?.trim() || null,
          landmark: input.landmark?.trim() || null,
          deliveryInstructions: input.deliveryInstructions?.trim() || null,
          isDefaultBilling: input.isDefaultBilling,
          isDefaultShipping: input.isDefaultShipping,
          isActive: true,
          createdByEmployeeId: empId,
          updatedByEmployeeId: empId,
        },
        include: {
          addressType: true,
          address: {
            include: {
              country: { select: { name: true } },
              region: { select: { name: true } },
            },
          },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerAddress',
        entityId: created.id,
        action: 'ADDRESS_ADDED',
        actorEmployeeId: empId,
        newValues: {
          addressTypeCode: addrType.code,
          isDefaultBilling: created.isDefaultBilling,
          isDefaultShipping: created.isDefaultShipping,
        },
        domainEvent: {
          eventType: 'customer.address_added',
          aggregateType: 'Customer',
          aggregateId: custId.toString(),
          payload: {
            companyId: cid.toString(),
            customerId: custId.toString(),
            customerCode: cust.customerCode,
            customerType: cust.customerType,
            status: cust.status,
            addressId: created.id.toString(),
            actorEmployeeId: empId ? empId.toString() : null,
          },
        },
      });

      return this.mapAddressDto(created);
    });
  }

  /**
   * Updates a customer address by creating a NEW immutable `addresses` row
   * so historical sales orders, invoices, and fulfillments referencing the old
   * `addresses.id` preserve their exact snapshot forever.
   */
  async updateAddress(
    companyId: string | bigint,
    customerId: string | bigint,
    customerAddressId: string | bigint,
    rawInput: Partial<CustomerAddressInput>,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerAddressDto> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const caId = BigInt(String(customerAddressId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerAddress.findFirst({
        where: { id: caId, companyId: cid, customerId: custId, deletedAt: null },
        include: { address: true, addressType: true },
      });
      if (!existing) {
        throw new CustomerDomainError(
          `Customer address #${customerAddressId} not found.`,
          'NOT_FOUND',
          404
        );
      }

      const merged = CustomerAddressInputSchema.parse({
        addressTypeCode: rawInput.addressTypeCode ?? existing.addressType.code,
        label: rawInput.label !== undefined ? rawInput.label : existing.label,
        countryId: rawInput.countryId ?? existing.address.countryId,
        regionId:
          rawInput.regionId !== undefined
            ? rawInput.regionId
            : existing.address.regionId?.toString() ?? null,
        cityName:
          rawInput.cityName !== undefined ? rawInput.cityName : existing.address.cityName,
        district:
          rawInput.district !== undefined ? rawInput.district : existing.address.district,
        street: rawInput.street !== undefined ? rawInput.street : existing.address.street,
        buildingNumber:
          rawInput.buildingNumber !== undefined
            ? rawInput.buildingNumber
            : existing.address.buildingNumber,
        floorNumber:
          rawInput.floorNumber !== undefined
            ? rawInput.floorNumber
            : existing.address.floorNumber,
        apartmentNumber:
          rawInput.apartmentNumber !== undefined
            ? rawInput.apartmentNumber
            : existing.address.apartmentNumber,
        postalCode:
          rawInput.postalCode !== undefined
            ? rawInput.postalCode
            : existing.address.postalCode,
        landmark:
          rawInput.landmark !== undefined ? rawInput.landmark : existing.landmark,
        latitude:
          rawInput.latitude !== undefined
            ? rawInput.latitude
            : existing.address.latitude !== null
              ? Number(existing.address.latitude)
              : null,
        longitude:
          rawInput.longitude !== undefined
            ? rawInput.longitude
            : existing.address.longitude !== null
              ? Number(existing.address.longitude)
              : null,
        recipientName:
          rawInput.recipientName !== undefined
            ? rawInput.recipientName
            : existing.recipientName,
        recipientPhone:
          rawInput.recipientPhone !== undefined
            ? rawInput.recipientPhone
            : existing.recipientPhone,
        deliveryInstructions:
          rawInput.deliveryInstructions !== undefined
            ? rawInput.deliveryInstructions
            : existing.deliveryInstructions,
        isDefaultBilling: rawInput.isDefaultBilling ?? existing.isDefaultBilling,
        isDefaultShipping: rawInput.isDefaultShipping ?? existing.isDefaultShipping,
      });

      const addrType = await tx.addressType.findUnique({
        where: { code: merged.addressTypeCode },
      });
      if (!addrType) {
        throw new CustomerDomainError(`Address type ${merged.addressTypeCode} not found.`);
      }

      const regionIdBig = await this.validateGeography(tx, merged.countryId, merged.regionId);

      if (merged.isDefaultBilling && !existing.isDefaultBilling) {
        await tx.customerAddress.updateMany({
          where: {
            companyId: cid,
            customerId: custId,
            isDefaultBilling: true,
            id: { not: caId },
          },
          data: { isDefaultBilling: false },
        });
      }
      if (merged.isDefaultShipping && !existing.isDefaultShipping) {
        await tx.customerAddress.updateMany({
          where: {
            companyId: cid,
            customerId: custId,
            isDefaultShipping: true,
            id: { not: caId },
          },
          data: { isDefaultShipping: false },
        });
      }

      // Create a fresh immutable Address row so historical documents keep the old Address snapshot
      const newAddr = await tx.address.create({
        data: {
          countryId: merged.countryId,
          regionId: regionIdBig,
          cityName: merged.cityName?.trim() || null,
          district: merged.district?.trim() || null,
          street: merged.street?.trim() || null,
          buildingNumber: merged.buildingNumber?.trim() || null,
          floorNumber: merged.floorNumber?.trim() || null,
          apartmentNumber: merged.apartmentNumber?.trim() || null,
          postalCode: merged.postalCode?.trim() || null,
          latitude: merged.latitude ?? null,
          longitude: merged.longitude ?? null,
        },
      });

      const updated = await tx.customerAddress.update({
        where: { id: caId },
        data: {
          addressId: newAddr.id,
          addressTypeId: addrType.id,
          label: merged.label?.trim() || null,
          recipientName: merged.recipientName?.trim() || null,
          recipientPhone: merged.recipientPhone?.trim() || null,
          landmark: merged.landmark?.trim() || null,
          deliveryInstructions: merged.deliveryInstructions?.trim() || null,
          isDefaultBilling: merged.isDefaultBilling,
          isDefaultShipping: merged.isDefaultShipping,
          updatedByEmployeeId: empId,
        },
        include: {
          addressType: true,
          address: {
            include: {
              country: { select: { name: true } },
              region: { select: { name: true } },
            },
          },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerAddress',
        entityId: caId,
        action: 'ADDRESS_UPDATED',
        actorEmployeeId: empId,
        oldValues: { addressId: existing.addressId.toString() },
        newValues: { addressId: newAddr.id.toString() },
      });

      return this.mapAddressDto(updated);
    });
  }

  /**
   * Soft-archive a customer address (never physically deletes).
   */
  async archiveAddress(
    companyId: string | bigint,
    customerId: string | bigint,
    customerAddressId: string | bigint,
    actorEmployeeId?: string | bigint | null
  ): Promise<void> {
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const caId = BigInt(String(customerAddressId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    await prisma.$transaction(async (tx) => {
      const existing = await tx.customerAddress.findFirst({
        where: { id: caId, companyId: cid, customerId: custId },
      });
      if (!existing) {
        throw new CustomerDomainError(
          `Customer address #${customerAddressId} not found.`,
          'NOT_FOUND',
          404
        );
      }

      await tx.customerAddress.update({
        where: { id: caId },
        data: {
          isActive: false,
          isDefaultBilling: false,
          isDefaultShipping: false,
          deletedAt: new Date(),
          updatedByEmployeeId: empId,
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerAddress',
        entityId: caId,
        action: 'ADDRESS_ARCHIVED',
        actorEmployeeId: empId,
      });
    });
  }

  /**
   * Atomically sets an active address as default BILLING, SHIPPING, or BOTH.
   */
  async setDefaultAddress(
    companyId: string | bigint,
    customerId: string | bigint,
    customerAddressId: string | bigint,
    rawInput: SetDefaultAddressInput,
    actorEmployeeId?: string | bigint | null
  ): Promise<CustomerAddressDto> {
    const input = SetDefaultAddressInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const custId = BigInt(String(customerId));
    const caId = BigInt(String(customerAddressId));
    const empId =
      actorEmployeeId !== undefined && actorEmployeeId !== null
        ? BigInt(String(actorEmployeeId))
        : null;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.customerAddress.findFirst({
        where: {
          id: caId,
          companyId: cid,
          customerId: custId,
          isActive: true,
          deletedAt: null,
        },
      });
      if (!existing) {
        throw new CustomerDomainError(
          'Active customer address not found.',
          'NOT_FOUND',
          404
        );
      }

      const setBilling = input.defaultType === 'BILLING' || input.defaultType === 'BOTH';
      const setShipping = input.defaultType === 'SHIPPING' || input.defaultType === 'BOTH';

      if (setBilling) {
        await tx.customerAddress.updateMany({
          where: {
            companyId: cid,
            customerId: custId,
            isDefaultBilling: true,
            id: { not: caId },
          },
          data: { isDefaultBilling: false },
        });
      }
      if (setShipping) {
        await tx.customerAddress.updateMany({
          where: {
            companyId: cid,
            customerId: custId,
            isDefaultShipping: true,
            id: { not: caId },
          },
          data: { isDefaultShipping: false },
        });
      }

      const updated = await tx.customerAddress.update({
        where: { id: caId },
        data: {
          ...(setBilling ? { isDefaultBilling: true } : {}),
          ...(setShipping ? { isDefaultShipping: true } : {}),
          updatedByEmployeeId: empId,
        },
        include: {
          addressType: true,
          address: {
            include: {
              country: { select: { name: true } },
              region: { select: { name: true } },
            },
          },
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: custId,
        entityType: 'CustomerAddress',
        entityId: caId,
        action: 'ADDRESS_DEFAULT_SET',
        actorEmployeeId: empId,
        newValues: { defaultType: input.defaultType },
      });

      return this.mapAddressDto(updated);
    });
  }
}

export const customerAddressService = new CustomerAddressService();

/**
 * Customer Master & Group Pricing Service
 * Feature: 010-transactions-management (US1: T013)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { CreateCustomerSchema, type CreateCustomerInput } from '@/modules/pos/schemas/pos.schema';
import type { CustomerAddressDto } from '@/modules/sales-channels/types/sales-channels.types';
import { normalizeEmail, normalizePhone } from '@/modules/customers/utils/customer-normalizers';

export interface CustomerDTO {
  id: string;
  companyId: string;
  customerGroupId: string | null;
  customerGroupName: string | null;
  discountPercent: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  creditLimit: string;
  currentBalance: string;
  paymentTerms: string | null;
  allowCreditSales: boolean;
  isActive: boolean;
  availableCreditBalance: string;
}

export class CustomerService {
  /**
   * Create a customer group for tiered discounts
   */
  async createCustomerGroup(params: {
    companyId: string;
    code: string;
    name: string;
    discountPercent?: string;
    priority?: number;
  }) {
    const group = await prisma.customerGroup.create({
      data: {
        companyId: BigInt(params.companyId),
        code: params.code,
        name: params.name,
        discountPercent: new Prisma.Decimal(
          new Decimal(params.discountPercent || '0').toFixed(2)
        ),
        priority: params.priority ?? 1,
        isActive: true,
      },
    });

    return {
      id: group.id.toString(),
      companyId: group.companyId.toString(),
      code: group.code,
      name: group.name,
      discountPercent: new Decimal(group.discountPercent.toString()).toFixed(2),
      priority: group.priority,
      isActive: group.isActive,
    };
  }

  /**
   * Create a new Customer
   */
  async createCustomer(input: CreateCustomerInput, defaultCompanyId?: string): Promise<CustomerDTO> {
    const validated = CreateCustomerSchema.parse(input);
    const companyIdStr = validated.companyId || defaultCompanyId;
    if (!companyIdStr) {
      throw new Error('Company ID is required to create a customer.');
    }

    const creditLim = new Decimal(validated.creditLimit || '0');
    const nameParts = validated.name.trim().split(/\s+/);
    const firstName = nameParts[0] || validated.name.trim();
    const lastName = nameParts.slice(1).join(' ') || '-';

    const created = await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.create({
        data: {
          companyId: BigInt(companyIdStr),
          customerGroupId: validated.customerGroupId ? BigInt(validated.customerGroupId) : null,
          customerCode: validated.code,
          customerType: 'INDIVIDUAL',
          name: validated.name,
          email: validated.email ?? null,
          normalizedEmail: normalizeEmail(validated.email ?? null),
          phone: validated.phone ?? null,
          normalizedPhone: normalizePhone(validated.phone ?? null),
          taxId: validated.taxId ?? null,
          creditLimit: new Prisma.Decimal(creditLim.toFixed(4)),
          currentBalance: new Prisma.Decimal('0.0000'),
          paymentTerms: validated.paymentTermsDays
            ? `NET_${validated.paymentTermsDays}`
            : null,
          allowCreditSales: creditLim.greaterThan(0),
          status: 'ACTIVE',
          approvalStatus: 'NOT_REQUIRED',
          isActive: true,
        },
      });

      await tx.customerIndividualDetail.create({
        data: {
          customerId: cust.id,
          customerType: 'INDIVIDUAL',
          firstName: firstName.slice(0, 100),
          lastName: lastName.slice(0, 100),
        },
      });

      return tx.customer.findUniqueOrThrow({
        where: { id: cust.id },
        include: {
          customerGroup: true,
          credits: {
            where: { status: { in: ['ACTIVE', 'AVAILABLE'] } },
          },
        },
      });
    });

    return this.mapCustomerDTO(created);
  }

  /**
   * Lookup customer by ID with group discount and available store credits
   */
  async getCustomerById(customerId: string, companyId?: string): Promise<CustomerDTO> {
    const customer = await prisma.customer.findFirst({
      where: {
        id: BigInt(customerId),
        ...(companyId ? { companyId: BigInt(companyId) } : {}),
      },
      include: {
        customerGroup: true,
        credits: {
          where: { status: { in: ['ACTIVE', 'AVAILABLE'] } },
        },
      },
    });

    if (!customer) {
      throw new Error(`Customer #${customerId} not found.`);
    }

    return this.mapCustomerDTO(customer);
  }

  /**
   * Search customers by code, name, or phone
   */
  async listCustomers(params: {
    companyId: string;
    search?: string;
    onlyActive?: boolean;
    limit?: number;
  }): Promise<CustomerDTO[]> {
    const where: Prisma.CustomerWhereInput = {
      companyId: BigInt(params.companyId),
      ...(params.onlyActive ? { isActive: true } : {}),
    };

    if (params.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { customerCode: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.customer.findMany({
      where,
      include: {
        customerGroup: true,
        credits: {
          where: { status: { in: ['ACTIVE', 'AVAILABLE'] } },
        },
      },
      orderBy: { name: 'asc' },
      take: params.limit || 50,
    });

    return rows.map((r) => this.mapCustomerDTO(r));
  }

  /**
   * Recalculate cart line discounts when switching customer in POS (Edge Case: Customer changed mid-cart)
   */
  async recalculateCartPricesForCustomer(params: {
    companyId: string;
    customerId: string | null;
    items: Array<{
      inventoryItemId: string;
      quantity: string;
      unitPrice: string;
    }>;
  }): Promise<
    Array<{
      inventoryItemId: string;
      quantity: string;
      unitPrice: string;
      discountAmount: string;
      discountPercent: string;
      netLineTotal: string;
    }>
  > {
    let discountPct = new Decimal(0);
    if (params.customerId) {
      const customer = await this.getCustomerById(params.customerId, params.companyId);
      discountPct = new Decimal(customer.discountPercent || '0');
    }

    return params.items.map((item) => {
      const qty = new Decimal(item.quantity);
      const price = new Decimal(item.unitPrice);
      const gross = qty.times(price);
      const discountAmt = gross
        .times(discountPct)
        .dividedBy(100)
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      const net = gross.minus(discountAmt).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

      return {
        inventoryItemId: item.inventoryItemId,
        quantity: qty.toFixed(4),
        unitPrice: price.toFixed(4),
        discountAmount: discountAmt.toFixed(4),
        discountPercent: discountPct.toFixed(2),
        netLineTotal: net.toFixed(4),
      };
    });
  }

  /**
   * List active addresses for a customer
   */
  async listCustomerAddresses(companyId: string, customerId: string): Promise<CustomerAddressDto[]> {
    const addresses = await prisma.customerAddress.findMany({
      where: {
        companyId: BigInt(companyId),
        customerId: BigInt(customerId),
        isActive: true,
      },
      include: {
        address: true,
        addressType: true,
      },
      orderBy: [
        { isDefaultShipping: 'desc' },
        { isDefaultBilling: 'desc' },
        { id: 'asc' },
      ],
    });

    return addresses.map((ca) => ({
      id: ca.id.toString(),
      companyId: ca.companyId.toString(),
      customerId: ca.customerId.toString(),
      addressId: ca.addressId.toString(),
      addressTypeId: ca.addressTypeId,
      addressTypeName: ca.addressType?.name ?? undefined,
      label: ca.label,
      isDefaultShipping: ca.isDefaultShipping,
      isDefaultBilling: ca.isDefaultBilling,
      countryId: ca.address.countryId,
      regionId: ca.address.regionId ? ca.address.regionId.toString() : null,
      cityName: ca.address.cityName || '',
      district: ca.address.district,
      street: ca.address.street || '',
      postalCode: ca.address.postalCode,
      createdAt: ca.createdAt.toISOString(),
      updatedAt: ca.updatedAt.toISOString(),
    }));
  }

  /**
   * Create or update a customer address with single-default enforcement
   */
  async upsertCustomerAddress(params: {
    companyId: string;
    customerId: string;
    customerAddressId?: string;
    addressId?: string;
    addressTypeId: number;
    label?: string | null;
    recipientName?: string | null;
    recipientPhone?: string | null;
    isDefaultShipping?: boolean;
    isDefaultBilling?: boolean;
    countryId: number;
    regionId?: string | null;
    cityName: string;
    district?: string | null;
    street: string;
    postalCode?: string | null;
  }): Promise<CustomerAddressDto> {
    const companyIdBig = BigInt(params.companyId);
    const customerIdBig = BigInt(params.customerId);

    // Verify customer exists
    const customer = await prisma.customer.findFirst({
      where: { id: customerIdBig, companyId: companyIdBig },
    });
    if (!customer) {
      throw new Error(`Customer #${params.customerId} not found.`);
    }

    return await prisma.$transaction(async (tx) => {
      if (params.isDefaultShipping) {
        await tx.customerAddress.updateMany({
          where: { companyId: companyIdBig, customerId: customerIdBig, isDefaultShipping: true },
          data: { isDefaultShipping: false },
        });
      }
      if (params.isDefaultBilling) {
        await tx.customerAddress.updateMany({
          where: { companyId: companyIdBig, customerId: customerIdBig, isDefaultBilling: true },
          data: { isDefaultBilling: false },
        });
      }

      let addressIdBig: bigint;
      if (params.addressId) {
        addressIdBig = BigInt(params.addressId);
        await tx.address.update({
          where: { id: addressIdBig },
          data: {
            countryId: params.countryId,
            regionId: params.regionId ? BigInt(params.regionId) : null,
            cityName: params.cityName,
            district: params.district ?? null,
            street: params.street,
            postalCode: params.postalCode ?? null,
          },
        });
      } else {
        const createdAddr = await tx.address.create({
          data: {
            countryId: params.countryId,
            regionId: params.regionId ? BigInt(params.regionId) : null,
            cityName: params.cityName,
            district: params.district ?? null,
            street: params.street,
            postalCode: params.postalCode ?? null,
          },
        });
        addressIdBig = createdAddr.id;
      }

      let caRecord;
      if (params.customerAddressId) {
        caRecord = await tx.customerAddress.update({
          where: { id: BigInt(params.customerAddressId) },
          data: {
            addressTypeId: params.addressTypeId,
            label: params.label ?? null,
            recipientName: params.recipientName ?? null,
            recipientPhone: params.recipientPhone ?? null,
            isDefaultShipping: params.isDefaultShipping ?? false,
            isDefaultBilling: params.isDefaultBilling ?? false,
            isActive: true,
          },
          include: { address: true, addressType: true },
        });
      } else {
        caRecord = await tx.customerAddress.upsert({
          where: {
            customerId_addressId: {
              customerId: customerIdBig,
              addressId: addressIdBig,
            },
          },
          update: {
            addressTypeId: params.addressTypeId,
            label: params.label ?? null,
            recipientName: params.recipientName ?? null,
            recipientPhone: params.recipientPhone ?? null,
            isDefaultShipping: params.isDefaultShipping ?? false,
            isDefaultBilling: params.isDefaultBilling ?? false,
            isActive: true,
          },
          create: {
            companyId: companyIdBig,
            customerId: customerIdBig,
            addressId: addressIdBig,
            addressTypeId: params.addressTypeId,
            label: params.label ?? null,
            recipientName: params.recipientName ?? null,
            recipientPhone: params.recipientPhone ?? null,
            isDefaultShipping: params.isDefaultShipping ?? false,
            isDefaultBilling: params.isDefaultBilling ?? false,
            isActive: true,
          },
          include: { address: true, addressType: true },
        });
      }

      return {
        id: caRecord.id.toString(),
        companyId: caRecord.companyId.toString(),
        customerId: caRecord.customerId.toString(),
        addressId: caRecord.addressId.toString(),
        addressTypeId: caRecord.addressTypeId,
        addressTypeName: caRecord.addressType?.name ?? undefined,
        label: caRecord.label,
        isDefaultShipping: caRecord.isDefaultShipping,
        isDefaultBilling: caRecord.isDefaultBilling,
        countryId: caRecord.address.countryId,
        regionId: caRecord.address.regionId ? caRecord.address.regionId.toString() : null,
        cityName: caRecord.address.cityName || '',
        district: caRecord.address.district,
        street: caRecord.address.street || '',
        postalCode: caRecord.address.postalCode,
        createdAt: caRecord.createdAt.toISOString(),
        updatedAt: caRecord.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Soft-delete customer address
   */
  async deleteCustomerAddress(params: {
    companyId: string;
    customerId: string;
    customerAddressId: string;
  }): Promise<void> {
    await prisma.customerAddress.updateMany({
      where: {
        id: BigInt(params.customerAddressId),
        companyId: BigInt(params.companyId),
        customerId: BigInt(params.customerId),
      },
      data: {
        isActive: false,
        isDefaultShipping: false,
        isDefaultBilling: false,
        deletedAt: new Date(),
      },
    });
  }

  /**
   * Validate customer eligibility and credit capacity for channel checkout
   */
  async validateCustomerForChannelOrder(params: {
    companyId: string;
    customerId: string;
    orderAmount?: string;
    allowCreditSales?: boolean;
  }): Promise<{ isValid: boolean; customer: CustomerDTO; remainingCredit: string }> {
    const customer = await this.getCustomerById(params.customerId, params.companyId);
    if (!customer.isActive) {
      throw new Error(`Customer #${customer.code} is inactive.`);
    }

    const creditLimitDec = new Decimal(customer.creditLimit);
    const balanceDec = new Decimal(customer.currentBalance);
    const remainingCreditDec = Decimal.max(0, creditLimitDec.minus(balanceDec));

    if (params.allowCreditSales && params.orderAmount) {
      const orderAmtDec = new Decimal(params.orderAmount);
      if (customer.allowCreditSales === false) {
        throw new Error(`Credit sales are not allowed for customer #${customer.code}.`);
      }
      if (remainingCreditDec.lessThan(orderAmtDec)) {
        throw new Error(
          `Customer credit limit exceeded: required ${orderAmtDec.toFixed(4)}, remaining available credit is ${remainingCreditDec.toFixed(4)}.`
        );
      }
    }

    return {
      isValid: true,
      customer,
      remainingCredit: remainingCreditDec.toFixed(4),
    };
  }

  private mapCustomerDTO(customer: any): CustomerDTO {
    const availableCredit = (customer.credits || []).reduce(
      (acc: Decimal, c: any) => acc.plus(new Decimal(c.remainingAmount.toString())),
      new Decimal(0)
    );

    return {
      id: customer.id.toString(),
      companyId: customer.companyId.toString(),
      customerGroupId: customer.customerGroupId ? customer.customerGroupId.toString() : null,
      customerGroupName: customer.customerGroup?.name ?? null,
      discountPercent: customer.customerGroup?.discountPercent
        ? new Decimal(customer.customerGroup.discountPercent.toString()).toFixed(2)
        : '0.00',
      code: customer.customerCode,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      taxId: customer.taxId,
      creditLimit: new Decimal(customer.creditLimit.toString()).toFixed(4),
      currentBalance: new Decimal(customer.currentBalance.toString()).toFixed(4),
      paymentTerms: customer.paymentTerms,
      allowCreditSales: customer.allowCreditSales,
      isActive: customer.isActive,
      availableCreditBalance: availableCredit.toFixed(4),
    };
  }
}

export const customerService = new CustomerService();

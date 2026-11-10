/**
 * Customer Master & Group Pricing Service
 * Feature: 010-transactions-management (US1: T013)
 */

import Decimal from 'decimal.js';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import { CreateCustomerSchema, type CreateCustomerInput } from '@/modules/pos/schemas/pos.schema';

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

    const created = await prisma.customer.create({
      data: {
        companyId: BigInt(companyIdStr),
        customerGroupId: validated.customerGroupId ? BigInt(validated.customerGroupId) : null,
        customerCode: validated.code,
        name: validated.name,
        email: validated.email ?? null,
        phone: validated.phone ?? null,
        taxId: validated.taxId ?? null,
        creditLimit: new Prisma.Decimal(creditLim.toFixed(4)),
        currentBalance: new Prisma.Decimal('0.0000'),
        paymentTerms: validated.paymentTermsDays
          ? `NET_${validated.paymentTermsDays}`
          : null,
        allowCreditSales: creditLim.greaterThan(0),
        isActive: true,
      },
      include: {
        customerGroup: true,
        credits: {
          where: { status: { in: ['ACTIVE', 'AVAILABLE'] } },
        },
      },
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

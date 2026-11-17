/**
 * User Story 4 Tests: Multi-Address, Independent Default Billing/Shipping, Geography, Contacts & Immutable Snapshots
 * Feature: 018-customer-management (T045)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService } from '@/modules/customers/services/customer.service';
import { customerAddressService } from '@/modules/customers/services/customer-address.service';
import { customerContactService } from '@/modules/customers/services/customer-contact.service';
import { salesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';

describe('US4: Customer Addresses, Default Billing/Shipping, Contacts & Snapshot Immutability', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let branchId: bigint;
  let warehouseId: bigint;
  let employeeId: bigint;
  let currencyId: number;
  let country1Id: number;
  let region1Id: bigint;
  const createdCustomerIds: bigint[] = [];
  const createdOrderIds: bigint[] = [];

  beforeAll(async () => {
    const company =
      (await prisma.company.findFirst({
        where: { code: 'COMPANY-ENTERPRISE', isActive: true },
      })) ??
      (await prisma.company.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { id: 'asc' },
      }));
    companyId = company.id;
    currencyId = company.defaultCurrencyId;

    const branch = await prisma.branch.findFirstOrThrow({
      where: { companyId, isActive: true },
    });
    branchId = branch.id;

    const wh = await prisma.warehouse.findFirstOrThrow({
      where: { branchId },
    });
    warehouseId = wh.id;

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    employeeId = emp.id;

    const country = await prisma.country.findFirstOrThrow({ orderBy: { id: 'asc' } });
    country1Id = country.id;
    let reg = await prisma.region.findFirst({ where: { countryId: country1Id } });
    if (!reg) {
      reg = await prisma.region.create({
        data: {
          countryId: country1Id,
          code: `US4-REG-${suffix}`,
          name: `US4 Region ${suffix}`,
          regionType: 'GOVERNORATE',
        },
      });
    }
    region1Id = reg.id;
  });

  afterAll(async () => {
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
        if (createdOrderIds.length > 0) {
          await tx.salesFulfillment.deleteMany({
            where: { salesOrderId: { in: createdOrderIds } },
          });
          await tx.salesOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
        }
        if (createdCustomerIds.length > 0) {
          await tx.customerContact.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAddress.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        }
      })
      .catch(() => {});
  });

  it('manages multiple addresses with independent billing/shipping defaults, soft-archive, and immutable historical snapshots', async () => {
    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `Logistics Corp ${suffix}`,
        phone: `+20102030${suffix}`,
        source: 'MANUAL',
        businessDetails: { legalName: `Logistics Corp LLC ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(cust.id));

    const addr1 = await customerAddressService.addAddress(
      companyId,
      cust.id,
      {
        addressTypeCode: 'WORK',
        label: 'HQ Office',
        countryId: country1Id,
        regionId: region1Id.toString(),
        cityName: 'Cairo',
        street: '10 Nile Corniche',
        latitude: 30.0444,
        longitude: 31.2357,
        recipientName: 'Ahmed Ali',
        recipientPhone: '+201000001111',
        deliveryInstructions: 'Call 15 mins prior',
        isDefaultBilling: true,
        isDefaultShipping: true,
      },
      employeeId
    );
    expect(addr1.isDefaultBilling).toBe(true);
    expect(addr1.isDefaultShipping).toBe(true);

    const addr2 = await customerAddressService.addAddress(
      companyId,
      cust.id,
      {
        addressTypeCode: 'SHIPPING',
        label: 'Warehouse Dock',
        countryId: country1Id,
        regionId: region1Id.toString(),
        cityName: 'Alexandria',
        street: '45 Port Road',
        recipientName: 'Dock Supervisor',
        recipientPhone: '+201222223333',
        isDefaultBilling: false,
        isDefaultShipping: true,
      },
      employeeId
    );
    expect(addr2.isDefaultShipping).toBe(true);
    expect(addr2.isDefaultBilling).toBe(false);

    // Billing default stays on addr1 while Shipping default switched to addr2
    const afterAdd = await customerAddressService.listAddresses(companyId, cust.id);
    const refreshed1 = afterAdd.find((a) => a.id === addr1.id)!;
    expect(refreshed1.isDefaultBilling).toBe(true);
    expect(refreshed1.isDefaultShipping).toBe(false);

    // Simulate historical SalesOrder + SalesFulfillment pointing to addr2.addressId
    const order = await prisma.salesOrder.create({
      data: {
        companyId,
        branchId,
        customerId: BigInt(cust.id),
        orderNumber: `SO-US4-${suffix}`,
        orderDate: new Date(),
        currencyId,
        subtotal: 100,
        grandTotal: 100,
        shippingAddressId: BigInt(addr2.addressId),
        createdByEmployeeId: employeeId,
      },
    });
    createdOrderIds.push(order.id);

    const fulfillment = await prisma.salesFulfillment.create({
      data: {
        companyId,
        branchId,
        warehouseId,
        salesOrderId: order.id,
        fulfillmentNumber: `FUL-US4-${suffix}`,
        deliveryContactName: addr2.recipientName,
        deliveryPhone: addr2.recipientPhone,
        shippingAddressId: BigInt(addr2.addressId),
      },
    });

    // Updating addr2 creates a NEW Address row so historical order/fulfillment keeps "45 Port Road"
    const updatedAddr2 = await customerAddressService.updateAddress(
      companyId,
      cust.id,
      addr2.id,
      { street: '99 New Highway', cityName: 'Giza' },
      employeeId
    );
    expect(updatedAddr2.street).toBe('99 New Highway');
    expect(updatedAddr2.addressId).not.toBe(addr2.addressId);

    const driverProj = await salesFulfillmentService.getDeliveryDriverFulfillmentProjection(
      companyId,
      fulfillment.id
    );
    expect(driverProj.recipientName).toBe('Dock Supervisor');
    expect(driverProj.shippingAddress?.street).toBe('45 Port Road');
    expect((driverProj as any).creditLimit).toBeUndefined();
    expect((driverProj as any).taxId).toBeUndefined();

    // Soft-archive addr1
    await customerAddressService.archiveAddress(companyId, cust.id, addr1.id, employeeId);
    const activeList = await customerAddressService.listAddresses(companyId, cust.id);
    expect(activeList.some((a) => a.id === addr1.id)).toBe(false);
  });

  it('manages multiple customer contacts with single active primary contact constraint', async () => {
    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `Contacts Biz ${suffix}`,
        source: 'MANUAL',
        businessDetails: { legalName: `Contacts Biz LLC ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(cust.id));

    const c1 = await customerContactService.addContact(
      companyId,
      cust.id,
      {
        contactName: 'Mona Ibrahim',
        jobTitle: 'Procurement Lead',
        phone: '+201001112222',
        email: 'mona@biz.local',
        isPrimary: true,
        isActive: true,
      },
      employeeId
    );
    expect(c1.isPrimary).toBe(true);

    const c2 = await customerContactService.addContact(
      companyId,
      cust.id,
      {
        contactName: 'Karim Adel',
        jobTitle: 'AP Manager',
        phone: '+201009998888',
        isPrimary: true,
        isActive: true,
      },
      employeeId
    );
    expect(c2.isPrimary).toBe(true);

    const contacts = await customerContactService.listContacts(companyId, cust.id);
    const primaryContacts = contacts.filter((c) => c.isPrimary);
    expect(primaryContacts).toHaveLength(1);
    expect(primaryContacts[0].id).toBe(c2.id);
  });
});

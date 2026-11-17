/**
 * User Story 3 Tests: Customer Groups, Tags, History, Delete Guard, Pricing & Promotions
 * Feature: 018-customer-management (T031)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerService, CustomerDomainError } from '@/modules/customers/services/customer.service';
import { customerGroupService } from '@/modules/customers/services/customer-group.service';
import { customerTagService } from '@/modules/customers/services/customer-tag.service';
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service';
import { conditionEvaluatorService } from '@/modules/promotions/services/condition-evaluator.service';

describe('US3: Customer Groups, Tags, History, Delete Protection & Pricing/Promotion Integration', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let employeeId: bigint;
  let currencyId: number;
  let priceListId: bigint;
  const createdCustomerIds: bigint[] = [];
  const createdGroupIds: bigint[] = [];
  const createdTagIds: bigint[] = [];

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

    const emp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE', primaryBranch: { companyId } },
    });
    employeeId = emp.id;

    const pl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL-US3-${suffix}`,
        name: `VIP Group PL ${suffix}`,
        type: 'WHOLESALE',
        status: 'ACTIVE',
      },
    });
    priceListId = pl.id;
  });

  afterAll(async () => {
    await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
        if (createdCustomerIds.length > 0) {
          await tx.customerTagAssignment.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerCreditProfile.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerGroupHistory.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        }
        if (createdGroupIds.length > 0) {
          await tx.customerGroup.deleteMany({ where: { id: { in: createdGroupIds } } });
        }
        if (createdTagIds.length > 0) {
          await tx.customerTag.deleteMany({ where: { id: { in: createdTagIds } } });
        }
        if (priceListId) {
          await tx.priceList.deleteMany({ where: { id: priceListId } });
        }
      })
      .catch(() => {});
  });

  it('creates groups with price list & credit defaults, blocks inactive assignments & historical deletion, and logs group history', async () => {
    const vipGroup = await customerGroupService.createGroup(
      companyId,
      {
        code: `VIP-${suffix}`,
        name: `VIP Wholesale ${suffix}`,
        defaultPriceListId: priceListId.toString(),
        discountPercent: '12.50',
        allowCreditSales: true,
        defaultCreditLimit: '25000.0000',
        priority: 1,
        isActive: true,
      },
      employeeId
    );
    createdGroupIds.push(BigInt(vipGroup.id));
    expect(vipGroup.defaultPriceListId).toBe(priceListId.toString());
    expect(vipGroup.allowCreditSales).toBe(true);

    const unusedGroup = await customerGroupService.createGroup(
      companyId,
      {
        code: `UNUSED-${suffix}`,
        name: `Unused Group ${suffix}`,
        discountPercent: '0.00',
        allowCreditSales: false,
        defaultCreditLimit: '0.0000',
        priority: 5,
        isActive: false,
      },
      employeeId
    );
    createdGroupIds.push(BigInt(unusedGroup.id));

    // Assigning new customer to inactive group fails
    await expect(
      customerService.createCustomer(
        companyId,
        {
          customerType: 'INDIVIDUAL',
          displayName: `Inactive Group Test ${suffix}`,
          customerGroupId: unusedGroup.id,
          source: 'MANUAL',
          individualDetails: { firstName: 'Inactive', lastName: 'Group' },
        },
        employeeId
      )
    ).rejects.toThrow(CustomerDomainError);

    // Unused group can be deleted cleanly
    await customerGroupService.deleteGroup(companyId, unusedGroup.id, employeeId);

    // Create customer in VIP group
    const customer = await customerService.createCustomer(
      companyId,
      {
        customerType: 'BUSINESS',
        displayName: `VIP Buyer ${suffix}`,
        customerGroupId: vipGroup.id,
        source: 'MANUAL',
        businessDetails: { legalName: `VIP Buyer LLC ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(customer.id));
    expect(customer.customerGroupId).toBe(vipGroup.id);
    expect(customer.allowCreditSales).toBe(true);
    expect(customer.creditLimit).toBe('25000.0000');

    // Used group cannot be physically deleted
    await expect(
      customerGroupService.deleteGroup(companyId, vipGroup.id, employeeId)
    ).rejects.toThrow(/historical usage/i);

    const history = await prisma.customerGroupHistory.findMany({
      where: { customerId: BigInt(customer.id) },
    });
    expect(history).toHaveLength(1);
    expect(history[0].newGroupId).toBe(BigInt(vipGroup.id));

    // Pricing engine resolves CustomerGroup.defaultPriceListId when customerId is supplied
    const candidates = await PriceListAssignmentService.getCandidateAssignmentsForContext({
      companyId: companyId.toString(),
      customerId: customer.id,
      productId: '1',
      unitOfMeasureId: '1',
      quantity: '1',
    });
    expect(
      candidates.some(
        (c) => c.scopeType === 'CUSTOMER_GROUP' && c.priceListId === priceListId.toString()
      )
    ).toBe(true);
  });

  it('creates tags, assigns multiple tags to a customer, and evaluates customer group/tag promotion conditions', async () => {
    const tag1 = await customerTagService.createTag(
      companyId,
      { tagCode: `GOLD-${suffix}`, name: 'Gold Tier', color: '#f59e0b', isActive: true },
      employeeId
    );
    const tag2 = await customerTagService.createTag(
      companyId,
      { tagCode: `EXPORT-${suffix}`, name: 'Export Buyer', color: '#10b981', isActive: true },
      employeeId
    );
    createdTagIds.push(BigInt(tag1.id), BigInt(tag2.id));

    const cust = await customerService.createCustomer(
      companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: `Tagged Customer ${suffix}`,
        tagIds: [tag1.id],
        source: 'MANUAL',
        individualDetails: { firstName: 'Tagged', lastName: `Customer ${suffix}` },
      },
      employeeId
    );
    createdCustomerIds.push(BigInt(cust.id));

    const assigned = await customerTagService.assignTagsToCustomer(
      companyId,
      cust.id,
      { tagIds: [tag1.id, tag2.id] },
      employeeId
    );
    expect(assigned).toHaveLength(2);

    const promoEval = conditionEvaluatorService.evaluateConditionTree(
      {
        logicalOperator: 'AND',
        conditions: [
          { conditionType: 'CUSTOMER_TAG', operator: 'IN', jsonValues: [tag2.id] },
        ],
        childGroups: [],
      },
      {
        companyId: companyId.toString(),
        channel: 'POS',
        customerId: cust.id,
        customerTagIds: assigned.map((t) => t.id),
        customerTagCodes: assigned.map((t) => t.tagCode),
        lines: [
          {
            lineId: '1',
            inventoryItemId: '1',
            quantity: '1',
            unitPrice: '100',
            lineSubtotal: '100',
          },
        ],
      }
    );
    expect(promoEval.matched).toBe(true);
  });
});

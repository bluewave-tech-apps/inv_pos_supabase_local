import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { customerSettingsService } from '@/modules/customers/services/customer-settings.service';
import { customerAuthService } from '@/modules/customers/services/customer-auth.service';

describe('Phase 0 Foundation: Customer Schema, Constraints, Walk-in Seed, Storage & RLS', () => {
  const suffix = Date.now().toString().slice(-6);
  let companyId: bigint;
  let country1Id: number;
  let country2Id: number;
  let regionFromCountry2Id: bigint;
  let createdCustomerIds: bigint[] = [];
  let createdAddressIds: bigint[] = [];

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

    const countries = await prisma.country.findMany({
      take: 2,
      orderBy: { id: 'asc' },
    });
    country1Id = countries[0].id;
    country2Id = countries[1]?.id ?? countries[0].id;

    let reg = await prisma.region.findFirst({
      where: { countryId: country2Id },
    });
    if (!reg) {
      reg = await prisma.region.create({
        data: {
          countryId: country2Id,
          code: `P0-REG-${suffix}`,
          name: `Phase0 Region ${suffix}`,
          regionType: 'GOVERNORATE',
        },
      });
    }
    regionFromCountry2Id = reg.id;
  });

  afterAll(async () => {
    if (createdCustomerIds.length > 0) {
      await prisma
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`);
          await tx.customerIndividualDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerBusinessDetail.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAddress.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customerAuditLog.deleteMany({
            where: { customerId: { in: createdCustomerIds } },
          });
          await tx.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
        })
        .catch(() => {});
    }
    for (const addrId of createdAddressIds) {
      await prisma.address.deleteMany({ where: { id: addrId } }).catch(() => {});
    }
  });

  it('verifies RLS is enabled on all 18 customer tables and private bucket exists', async () => {
    const rlsRows = await prisma.$queryRaw<Array<{ relname: string; relrowsecurity: boolean }>>`
      SELECT c.relname, c.relrowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname IN (
          'customer_groups', 'customers', 'customer_individual_details',
          'customer_business_details', 'customer_addresses', 'customer_contacts',
          'customer_tags', 'customer_tag_assignments', 'customer_group_history',
          'customer_credit_profiles', 'customer_credit_holds', 'customer_credit_limit_history',
          'customer_notes', 'customer_documents', 'customer_merge_history',
          'customer_audit_logs', 'customer_external_references', 'customer_settings'
        )
    `;
    expect(rlsRows.length).toBe(18);
    for (const row of rlsRows) {
      expect(row.relrowsecurity).toBe(true);
    }

    const buckets = await prisma.$queryRaw<Array<{ id: string; public: boolean }>>`
      SELECT id, public FROM storage.buckets WHERE id = 'customer-documents'
    `;
    expect(buckets).toHaveLength(1);
    expect(buckets[0].public).toBe(false);
  });

  it('verifies permanent Walk-in Customer (CUS-WALKIN) and customer_settings defaults are seeded', async () => {
    const settings = await customerSettingsService.getSettings(companyId);
    expect(settings.companyId).toBe(companyId.toString());
    expect(settings.walkinCustomerId).toBeTruthy();

    const walkin = await prisma.customer.findUniqueOrThrow({
      where: { id: BigInt(settings.walkinCustomerId!) },
      include: { individualDetails: true },
    });
    expect(walkin.isWalkin).toBe(true);
    expect(walkin.customerCode).toBe('CUS-WALKIN');
    expect(walkin.status).toBe('ACTIVE');
    expect(walkin.allowCreditSales).toBe(false);
    expect(walkin.individualDetails).not.toBeNull();

    // Constraint prevents flipping walk-in to INACTIVE
    await expect(
      prisma.customer.update({
        where: { id: walkin.id },
        data: { status: 'INACTIVE' },
      })
    ).rejects.toThrow();
  });

  it('enforces deferred subtype completeness and mutual exclusion between Individual and Business', async () => {
    // 1. Creating an INDIVIDUAL customer without customer_individual_details fails on commit
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.customer.create({
          data: {
            companyId,
            customerCode: `P0-ORPHAN-${suffix}`,
            customerType: 'INDIVIDUAL',
            name: 'Orphan Customer',
          },
        });
      })
    ).rejects.toThrow(/customer_individual_details/i);

    // 2. Creating an INDIVIDUAL customer with valid detail succeeds, and inserting business detail fails
    const validInd = await prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: {
          companyId,
          customerCode: `P0-IND-${suffix}`,
          customerType: 'INDIVIDUAL',
          name: 'Valid Individual',
        },
      });
      await tx.customerIndividualDetail.create({
        data: {
          customerId: c.id,
          customerType: 'INDIVIDUAL',
          firstName: 'Valid',
          lastName: 'Individual',
        },
      });
      return c;
    });
    createdCustomerIds.push(validInd.id);

    await expect(
      prisma.customerBusinessDetail.create({
        data: {
          customerId: validInd.id,
          customerType: 'BUSINESS',
          legalName: 'Should Fail Corp',
        },
      })
    ).rejects.toThrow();
  });

  it('enforces geography hierarchy and coordinate bounds on addresses', async () => {
    if (country1Id !== country2Id) {
      await expect(
        prisma.address.create({
          data: {
            countryId: country1Id,
            regionId: regionFromCountry2Id,
            cityName: 'Invalid Hierarchy City',
          },
        })
      ).rejects.toThrow(/belongs to country/i);
    }

    await expect(
      prisma.address.create({
        data: {
          countryId: country1Id,
          cityName: 'Bad GPS',
          latitude: 120.5,
        },
      })
    ).rejects.toThrow(/Latitude/i);
  });

  it('enforces partial unique indexes on default billing/shipping addresses and append-only audit log', async () => {
    const cust = await prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: {
          companyId,
          customerCode: `P0-ADDR-${suffix}`,
          customerType: 'INDIVIDUAL',
          name: 'Address Constraint Cust',
        },
      });
      await tx.customerIndividualDetail.create({
        data: {
          customerId: c.id,
          customerType: 'INDIVIDUAL',
          firstName: 'Address',
          lastName: 'Test',
        },
      });
      return c;
    });
    createdCustomerIds.push(cust.id);

    const addrType = await prisma.addressType.findFirstOrThrow({ where: { code: 'SHIPPING' } });
    const a1 = await prisma.address.create({
      data: { countryId: country1Id, cityName: 'Cairo' },
    });
    const a2 = await prisma.address.create({
      data: { countryId: country1Id, cityName: 'Giza' },
    });
    createdAddressIds.push(a1.id, a2.id);

    const ca1 = await prisma.customerAddress.create({
      data: {
        companyId,
        customerId: cust.id,
        addressId: a1.id,
        addressTypeId: addrType.id,
        isDefaultShipping: true,
        isActive: true,
      },
    });

    await expect(
      prisma.customerAddress.create({
        data: {
          companyId,
          customerId: cust.id,
          addressId: a2.id,
          addressTypeId: addrType.id,
          isDefaultShipping: true,
          isActive: true,
        },
      })
    ).rejects.toThrow();

    // Physical DELETE on customer_addresses is blocked by trigger
    await expect(
      prisma.customerAddress.delete({ where: { id: ca1.id } })
    ).rejects.toThrow(/soft-archive/i);

    // Append-only audit log blocks UPDATE/DELETE
    const audit = await prisma.customerAuditLog.create({
      data: {
        companyId,
        customerId: cust.id,
        entityType: 'Customer',
        entityId: cust.id.toString(),
        action: 'TEST_EVENT',
      },
    });
    await expect(
      prisma.customerAuditLog.update({
        where: { id: audit.id },
        data: { action: 'TAMPERED' },
      })
    ).rejects.toThrow(/append-only/i);
  });

  it('verifies CustomerAuthService blocks unauthorized access and self-approval', async () => {
    const unauth = await customerAuthService.evaluate({
      companyId,
      employeeId: null,
      requiredPermission: 'customers.view',
    });
    expect(unauth.allowed).toBe(false);
    expect(unauth.code).toBe('UNAUTHORIZED');

    expect(() => customerAuthService.assertNotSelfApproval(10n, 10n)).toThrow(
      /Maker-checker violation/i
    );
  });
});

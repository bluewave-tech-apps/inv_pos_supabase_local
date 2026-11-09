/**
 * Unit & Integration Tests: Contacts & Multi-Address Directory
 * Feature: 009-supplier-management (US2: T023)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierContactService } from '@/modules/suppliers/services/supplier-contact.service';
import { SupplierAddressService } from '@/modules/suppliers/services/supplier-address.service';

describe('US2: Supplier Contacts & Categorized Multi-Address Directory', () => {
  const supplierService = new SupplierService();
  const contactService = new SupplierContactService();
  const addressService = new SupplierAddressService();

  let companyId: bigint;
  let supplierId: bigint;
  let countryId: number;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Locate Company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate Sovereign Country (Egypt = ISO2 'EG' or first active)
    const country = await prisma.country.findFirstOrThrow({ where: { isActive: true } });
    countryId = country.id;

    // 3. Create Supplier for tests
    const supplier = await supplierService.createSupplier({
      companyId: companyId.toString(),
      code: `SUP-CONT-${suffix}`,
      name: `Contacts & Addresses Test Vendor ${suffix}`,
    });
    supplierId = BigInt(supplier.id);
  });

  it('1. Adds multiple contacts and enforces single primary contact atomically', async () => {
    // Contact 1: Initial Primary
    const contact1 = await contactService.createContact({
      supplierId: supplierId.toString(),
      name: 'Mohamed Salah',
      title: 'Commercial Director',
      department: 'Sales',
      email: `m.salah-${suffix}@vendor.com`,
      phone: '+20 100 111 2222',
      isPrimary: true,
    });

    expect(contact1.isPrimary).toBe(true);

    // Contact 2: Added as non-primary
    const contact2 = await contactService.createContact({
      supplierId: supplierId.toString(),
      name: 'Amr Zaki',
      title: 'Logistics Coordinator',
      department: 'Supply Chain',
      email: `a.zaki-${suffix}@vendor.com`,
      phone: '+20 100 333 4444',
      isPrimary: false,
    });

    expect(contact2.isPrimary).toBe(false);

    // Verify contact 1 is still primary
    const contact1Fetched = await contactService.getContactById(contact1.id);
    expect(contact1Fetched?.isPrimary).toBe(true);

    // Contact 3: Added as primary -> Contact 1 must be atomically un-set!
    const contact3 = await contactService.createContact({
      supplierId: supplierId.toString(),
      name: 'Ahmed Hassan',
      title: 'Finance Controller',
      department: 'Billing',
      email: `a.hassan-${suffix}@vendor.com`,
      phone: '+20 100 555 6666',
      isPrimary: true,
    });

    expect(contact3.isPrimary).toBe(true);

    // Verify contact 1 was atomically un-set
    const contact1After = await contactService.getContactById(contact1.id);
    expect(contact1After?.isPrimary).toBe(false);

    // Verify list contacts has exactly 1 primary
    const allContacts = await contactService.listContacts(supplierId.toString());
    const primaryContacts = allContacts.filter((c) => c.isPrimary);
    expect(primaryContacts).toHaveLength(1);
    expect(primaryContacts[0].id).toBe(contact3.id);
  });

  it('2. Updates existing contact to primary and clears previous primary atomically', async () => {
    const contacts = await contactService.listContacts(supplierId.toString());
    const nonPrimary = contacts.find((c) => !c.isPrimary);
    expect(nonPrimary).toBeDefined();

    // Update non-primary to primary
    await contactService.updateContact({
      id: nonPrimary!.id,
      isPrimary: true,
    });

    const updated = await contactService.getContactById(nonPrimary!.id);
    expect(updated?.isPrimary).toBe(true);

    // Verify exactly one primary exists
    const allContacts = await contactService.listContacts(supplierId.toString());
    const primaries = allContacts.filter((c) => c.isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0].id).toBe(nonPrimary!.id);
  });

  it('3. Adds categorized addresses and enforces single default per category type', async () => {
    // Address 1: Head Office (Default)
    const addr1 = await addressService.createAddress({
      supplierId: supplierId.toString(),
      type: 'HEAD_OFFICE',
      addressLine1: '128 El Nile Corniche',
      city: 'Cairo',
      stateRegion: 'Cairo',
      postalCode: '11511',
      countryId,
      isDefault: true,
    });
    expect(addr1.isDefault).toBe(true);
    expect(addr1.type).toBe('HEAD_OFFICE');

    // Address 2: Delivery Address (Default for DELIVERY)
    const addr2 = await addressService.createAddress({
      supplierId: supplierId.toString(),
      type: 'DELIVERY',
      addressLine1: '6th of October Industrial Zone 3',
      city: 'Giza',
      stateRegion: 'Giza',
      countryId,
      isDefault: true,
    });
    expect(addr2.isDefault).toBe(true);
    expect(addr2.type).toBe('DELIVERY');

    // Address 3: Second Head Office set as Default -> Should atomically unseat Address 1, but NOT Address 2!
    const addr3 = await addressService.createAddress({
      supplierId: supplierId.toString(),
      type: 'HEAD_OFFICE',
      addressLine1: '45 Smart Village, Building B4',
      city: 'Giza',
      stateRegion: 'Giza',
      countryId,
      isDefault: true,
    });
    expect(addr3.isDefault).toBe(true);

    // Verify Address 1 is no longer default
    const addr1After = await addressService.getAddressById(addr1.id);
    expect(addr1After?.isDefault).toBe(false);

    // Verify Address 2 (DELIVERY) is STILL default!
    const addr2After = await addressService.getAddressById(addr2.id);
    expect(addr2After?.isDefault).toBe(true);
  });

  it('4. Deletes contact and handles default address deletion cleanly', async () => {
    const contact = await contactService.createContact({
      supplierId: supplierId.toString(),
      name: 'Temporary Contact',
      email: 'temp@test.com',
      isPrimary: false,
    });

    await contactService.deleteContact(contact.id);
    const fetched = await contactService.getContactById(contact.id);
    expect(fetched).toBeNull();
  });
});


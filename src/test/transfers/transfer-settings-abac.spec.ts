/**
 * Vitest Integration Suite: US11 - Company-Wide Transit Warehouse & Transfer Policy Administration + ABAC Scope
 * Feature: 011-inventory-transfers (T075)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import {
  transferSettingsService,
  VIRTUAL_TRANSIT_WAREHOUSE_CODE,
} from '@/modules/transfers/services/transfer-settings.service';
import { transferScopeGuard } from '@/modules/transfers/guards/transfer-scope.guard';

describe('US11: Company-Wide Transit Warehouse, Transfer Policy Administration & ABAC Scope', () => {
  let companyId: bigint;

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;
  });

  it('maintains a singleton WH-TRANSIT-VIRTUAL warehouse per company, updates governance policies, and enforces ABAC warehouse & cost scope', async () => {
    // 1. Verify singleton Virtual Transit Warehouse
    const settings1 = await transferSettingsService.getOrCreateSettings(companyId);
    const settings2 = await transferSettingsService.getOrCreateSettings(companyId);

    expect(settings1.transitWarehouseId).toBe(settings2.transitWarehouseId);
    expect(settings1.transitWarehouseCode).toBe(VIRTUAL_TRANSIT_WAREHOUSE_CODE);

    // 2. Block direct transfer origin/destination selection of WH-TRANSIT-VIRTUAL
    await expect(
      transferSettingsService.assertNotTransitWarehouse(
        settings1.transitWarehouseId,
        'transfer source warehouse'
      )
    ).rejects.toThrow(/Virtual Transit Warehouse/i);

    // 3. Update company transfer governance policies and restore defaults
    const updated = await transferSettingsService.updateSettings({
      companyId,
      allowPartialDispatch: false,
      defaultAgingSlaHours: 72,
    });
    expect(updated.allowPartialDispatch).toBe(false);
    expect(updated.defaultAgingSlaHours).toBe(72);

    const restored = await transferSettingsService.updateSettings({
      companyId,
      allowPartialDispatch: true,
      defaultAgingSlaHours: 48,
    });
    expect(restored.allowPartialDispatch).toBe(true);
    expect(restored.defaultAgingSlaHours).toBe(48);

    // 4. Verify ABAC Warehouse Scope Guard
    expect(() =>
      transferScopeGuard.assertWarehouseAccess(
        {
          companyId,
          employeeId: 99n,
          authorizedWarehouseIds: [10n, 20n],
          hasCompanyWideScope: false,
        },
        30n,
        'dispatch'
      )
    ).toThrow(/ABAC Warehouse Scope Denied/i);

    expect(() =>
      transferScopeGuard.assertWarehouseAccess(
        {
          companyId,
          employeeId: 99n,
          authorizedWarehouseIds: [10n, 20n],
          hasCompanyWideScope: false,
        },
        20n,
        'dispatch'
      )
    ).not.toThrow();

    // 5. Verify Cost Visibility Masking
    const sampleTransfer = {
      id: '1',
      totalValuation: '500.0000',
      items: [{ id: '10', unitCost: '50.0000', totalValuation: '500.0000' }],
    };

    const masked = transferScopeGuard.maskCostFields(sampleTransfer, false);
    expect(masked.totalValuation).toBeNull();
    expect(masked.items[0].unitCost).toBeNull();
  });
});


/**
 * Seed Script: Company-Wide Virtual Transit Warehouse & Inventory Transfer Settings
 * Feature: 011-inventory-transfers (T011)
 */

import 'dotenv/config';
import { prisma } from '../../src/lib/db/prisma';
import { transferSettingsService } from '../../src/modules/transfers/services/transfer-settings.service';

export async function seedTransferSettings() {
  console.log('Seeding Company-Wide Virtual Transit Warehouses & Transfer Settings...');

  const companies = await prisma.company.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  });

  for (const company of companies) {
    const settings = await transferSettingsService.getOrCreateSettings(company.id);
    console.log(
      `✓ Company [${company.id.toString()}] ${company.legalName}: Virtual Transit Warehouse = ${settings.transitWarehouseCode} (ID: ${settings.transitWarehouseId})`
    );
  }

  console.log(`✓ Seeded Transfer Settings for ${companies.length} companies.`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('transfer-settings.seed.ts')) {
  seedTransferSettings()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to seed transfer settings:', err);
      process.exit(1);
    });
}

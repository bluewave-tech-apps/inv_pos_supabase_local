/**
 * Unit Tests: Stock Reservation Detail Lookup & Schema Validation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { GetReservationByIdRequestSchema } from '@/modules/stock-balance/schemas/stock-reservation.schema';
import { StockReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';

describe('StockReservationsService.getReservationById & Schema', () => {
  const service = new StockReservationsService();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects empty reservationId in GetReservationByIdRequestSchema', () => {
    const parsed = GetReservationByIdRequestSchema.safeParse({ reservationId: '' });
    expect(parsed.success).toBe(false);
  });

  it('throws when reservation does not exist or belongs to another company', async () => {
    const findFirstSpy = vi
      .spyOn(prisma.stockReservation, 'findFirst')
      .mockResolvedValueOnce(null);

    await expect(service.getReservationById('999', '1')).rejects.toThrow(
      'Stock reservation #999 not found.'
    );
    expect(findFirstSpy).toHaveBeenCalledWith({
      where: { id: 999n, companyId: 1n },
      select: { id: true },
    });
  });

  it('returns enriched line item details, remaining qty, and SALES_ORDER reference summary', async () => {
    vi.spyOn(prisma.stockReservation, 'findFirst').mockResolvedValueOnce({ id: 42n } as any);

    const now = new Date('2026-11-16T10:00:00.000Z');
    const expiresAt = new Date('2026-11-17T10:00:00.000Z');
    const batchExpiry = new Date('2027-06-01T00:00:00.000Z');

    vi.spyOn(prisma.stockReservation, 'findUniqueOrThrow').mockResolvedValueOnce({
      id: 42n,
      companyId: 1n,
      reservationNumber: 'RES-SO-001',
      referenceType: 'SALES_ORDER',
      referenceId: 'SO-B1-2026-000043',
      status: 'PARTIALLY_FULFILLED',
      expiresAt,
      notes: 'Priority customer order',
      createdByEmployee: { firstName: 'Sara', lastName: 'Ali' },
      cancelledByEmployee: null,
      createdAt: now,
      updatedAt: now,
      lines: [
        {
          id: 101n,
          inventoryItemId: 501n,
          warehouseId: 10n,
          locationId: 20n,
          batchId: 30n,
          quantityRequested: '10.0000',
          quantityReserved: '10.0000',
          quantityFulfilled: '3.0000',
          quantityReleased: '1.0000',
          inventoryItem: {
            inventoryCode: 'INV-100',
            productVariant: {
              variantName: 'Wireless Scanner Pro',
              sku: 'WSP-01',
            },
            stockUom: {
              code: 'PCS',
              symbol: 'pcs',
              name: 'Pieces',
            },
          },
          warehouse: {
            name: 'Main Warehouse',
            warehouseCode: 'WH-MAIN',
          },
          location: {
            locationCode: 'A-01-02',
            name: 'Rack A1',
          },
          batch: {
            batchNumber: 'BATCH-2026-01',
            expiryDate: batchExpiry,
          },
        },
      ],
    } as any);

    vi.spyOn(prisma.salesOrder, 'findFirst').mockResolvedValueOnce({
      id: 88n,
      orderNumber: 'SO-B1-2026-000043',
      status: 'CONFIRMED',
      customer: { name: 'Bluewave Retail' },
    } as any);

    const dto = await service.getReservationById('42', '1');

    expect(dto.reservationNumber).toBe('RES-SO-001');
    expect(dto.createdByEmployeeName).toBe('Sara Ali');
    expect(dto.referenceSummary).toEqual({
      entityType: 'SALES_ORDER',
      entityId: '88',
      documentNumber: 'SO-B1-2026-000043',
      status: 'CONFIRMED',
      subtitle: 'Customer: Bluewave Retail',
      routePath: '/sales/orders/88',
    });

    expect(dto.lines).toHaveLength(1);
    expect(dto.lines[0]).toMatchObject({
      id: '101',
      inventoryCode: 'INV-100',
      itemName: 'Wireless Scanner Pro',
      sku: 'WSP-01',
      uomCode: 'pcs',
      warehouseName: 'Main Warehouse',
      warehouseCode: 'WH-MAIN',
      locationCode: 'A-01-02',
      batchNumber: 'BATCH-2026-01',
      batchExpiryDate: batchExpiry.toISOString(),
      quantityRequested: '10.0000',
      quantityReserved: '10.0000',
      quantityFulfilled: '3.0000',
      quantityReleased: '1.0000',
      quantityRemaining: '6.0000',
    });
  });

  it('resolves TRANSFER_ORDER reference summary when referenceId matches transferNumber', async () => {
    vi.spyOn(prisma.stockReservation, 'findFirst').mockResolvedValueOnce({ id: 55n } as any);

    const now = new Date('2026-11-16T10:00:00.000Z');
    vi.spyOn(prisma.stockReservation, 'findUniqueOrThrow').mockResolvedValueOnce({
      id: 55n,
      companyId: 1n,
      reservationNumber: 'RES-TR-001',
      referenceType: 'TRANSFER_ORDER',
      referenceId: 'TR-2026-0005',
      status: 'ACTIVE',
      expiresAt: now,
      notes: null,
      createdByEmployee: null,
      cancelledByEmployee: null,
      createdAt: now,
      updatedAt: now,
      lines: [],
    } as any);

    vi.spyOn(prisma.inventoryTransfer, 'findFirst').mockResolvedValueOnce({
      id: 19n,
      transferNumber: 'TR-2026-0005',
      status: 'APPROVED',
      sourceWarehouse: { name: 'Central Hub' },
      destinationWarehouse: { name: 'Alexandria Branch' },
    } as any);

    const dto = await service.getReservationById('55', '1');

    expect(dto.referenceSummary).toEqual({
      entityType: 'TRANSFER_ORDER',
      entityId: '19',
      documentNumber: 'TR-2026-0005',
      status: 'APPROVED',
      subtitle: 'Central Hub -> Alexandria Branch',
      routePath: '/inventory/transfers/19',
    });
  });
});

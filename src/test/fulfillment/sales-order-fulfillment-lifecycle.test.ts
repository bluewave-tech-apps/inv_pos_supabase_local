import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockReservationsService as StockBalanceReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';
import { StockReservationsService as InventoryReservationsService } from '@/modules/inventory/services/stock-reservations.service';
import { FulfillmentAllocationService } from '@/modules/fulfillment/services/fulfillment-allocation.service';
import { ShipmentOrchestrationService } from '@/modules/fulfillment/services/shipment-orchestration.service';
import { stockReservationsService } from '@/modules/inventory/services/stock-reservations.service';
import { SalesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { salesInvoiceService } from '@/modules/sales/services/sales-invoice.service';

describe('Sales Order Fulfillment Lifecycle & Reservation Guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('StockReservationsService direct fulfillment guard (Option B)', () => {
    it('blocks direct fulfillment of SALES_ORDER reservations in stock-balance service', async () => {
      const svc = new StockBalanceReservationsService();
      vi.spyOn(prisma.stockReservation, 'findUnique').mockResolvedValueOnce({
        id: 1042n,
        companyId: 1n,
        reservationNumber: 'RES-SO-SO-B1537-2026-000023-5561',
        referenceType: 'SALES_ORDER',
        referenceId: 'SO-B1537-2026-000023',
        status: 'ACTIVE',
        lines: [],
      } as any);

      await expect(
        svc.fulfillReservation({
          reservationId: '1042',
          idempotencyKey: 'test-block-so-1',
          lines: [{ reservationLineId: '630', quantityToFulfill: '10' }],
        })
      ).rejects.toThrow(/cannot be fulfilled directly from Stock Reservations/i);
    });

    it('blocks direct fulfillment of FULFILLMENT reservations in inventory service', async () => {
      const svc = new InventoryReservationsService();
      vi.spyOn(prisma.stockReservation, 'findUnique').mockResolvedValueOnce({
        id: 2001n,
        companyId: 1n,
        reservationNumber: 'RES-FUL-001',
        referenceType: 'FULFILLMENT',
        referenceId: 'FUL-2026-0001',
        status: 'ACTIVE',
        lines: [],
      } as any);

      await expect(
        svc.fulfillReservation({
          reservationId: '2001',
          idempotencyKey: 'test-block-ful-1',
          lines: [{ reservationLineId: '701', quantityToFulfill: '5' }],
        })
      ).rejects.toThrow(/cannot be fulfilled directly from Stock Reservations/i);
    });
  });

  describe('Feature 020 allocation reuses SALES_ORDER reservation', () => {
    it('reuses existing active SALES_ORDER stock reservation without calling createReservation', async () => {
      const allocSvc = new FulfillmentAllocationService();
      const createSpy = vi.spyOn(stockReservationsService, 'createReservation');

      vi.spyOn(prisma.fulfillment, 'findFirst').mockResolvedValueOnce({
        id: 501n,
        companyId: 1n,
        branchId: 10n,
        warehouseId: 1267n,
        fulfillmentNumber: 'FUL-2026-0001',
        status: 'PENDING_ALLOCATION',
        crossBranchApproved: false,
        salesOrder: { branchId: 10n, orderNumber: 'SO-B1537-2026-000023' },
        lines: [
          {
            id: 601n,
            inventoryItemId: 2n,
            requestedQuantity: '10.0000',
          },
        ],
      } as any);

      vi.spyOn(prisma.warehouse, 'findUnique').mockResolvedValueOnce({
        id: 1267n,
        branchId: 10n,
        name: 'Suez Warehouse',
      } as any);

      vi.spyOn((allocSvc as any).countLockService, 'evaluateLock').mockResolvedValueOnce({
        isLocked: false,
      });

      vi.spyOn(prisma.stockReservation, 'findFirst').mockResolvedValueOnce({
        id: 1042n,
        reservationNumber: 'RES-SO-SO-B1537-2026-000023-5561',
        referenceType: 'SALES_ORDER',
        referenceId: 'SO-B1537-2026-000023',
        status: 'ACTIVE',
        lines: [
          {
            id: 630n,
            inventoryItemId: 2n,
            warehouseId: 1267n,
            quantityReserved: '10.0000',
            quantityFulfilled: '0.0000',
            quantityReleased: '0.0000',
          },
        ],
      } as any);

      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          fulfillmentLineItem: { update: vi.fn().mockResolvedValue({}) },
          fulfillment: { update: vi.fn().mockResolvedValue({}) },
          fulfillmentStatusHistory: { create: vi.fn().mockResolvedValue({}) },
        };
        return cb(tx);
      });

      const res = await allocSvc.allocateFulfillment({
        companyId: '1',
        fulfillmentId: '501',
        targetWarehouseId: '1267',
        idempotencyKey: 'alloc-reuse-1',
      });

      expect(createSpy).not.toHaveBeenCalled();
      expect(res.success).toBe(true);
      expect(res.reservationId).toBe('1042');
      expect(res.status).toBe('RESERVED');
    });
  });

  describe('Feature 020 postGoodsIssueForShipment updates SalesOrder & StockReservation', () => {
    it('syncs sales_order_lines, sales_orders, stock_reservations, and stock_balances on goods issue', async () => {
      const mockPosting = {
        postTransaction: vi.fn().mockResolvedValue({
          transactionId: '9905',
          transactionNumber: 'SI-9905',
          status: 'POSTED',
        }),
      };
      const shipSvc = new ShipmentOrchestrationService(mockPosting as any);

      vi.spyOn(prisma.shipment, 'findFirst').mockResolvedValueOnce({
        id: 701n,
        companyId: 1n,
        branchId: 10n,
        shipmentNumber: 'SHP-2026-0005',
        shipmentType: 'COMPANY_DELIVERY',
        status: 'DRAFT',
        goodsIssueTransactionId: null,
        fulfillmentId: 501n,
        fulfillment: {
          id: 501n,
          warehouseId: 1267n,
          lines: [
            {
              id: 601n,
              salesOrderLineId: 305n,
              inventoryItemId: 2n,
              stockReservationId: 1042n,
              issuedQuantity: '0.0000',
            },
          ],
          salesOrder: {
            id: 198n,
            status: 'PROCESSING',
            lines: [
              {
                id: 305n,
                inventoryItemId: 2n,
                warehouseId: 1267n,
                orderedQuantity: '10.0000',
                fulfilledQuantity: '0.0000',
                reservedQuantity: '10.0000',
              },
            ],
          },
        },
        items: [
          {
            id: 801n,
            fulfillmentLineId: 601n,
            inventoryItemId: 2n,
            shippedQuantity: '10.0000',
          },
        ],
        packages: [],
      } as any);

      const salesOrderUpdate = vi.fn().mockResolvedValue({});
      const salesOrderLineUpdate = vi.fn().mockResolvedValue({});
      const stockResUpdate = vi.fn().mockResolvedValue({});
      const stockResLineUpdate = vi.fn().mockResolvedValue({});
      const executeRaw = vi.fn().mockResolvedValue(1);

      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          shipment: { update: vi.fn().mockResolvedValue({ id: 701n, status: 'READY_FOR_DISPATCH' }) },
          package: { updateMany: vi.fn().mockResolvedValue({}) },
          fulfillmentLineItem: { update: vi.fn().mockResolvedValue({}) },
          fulfillment: { update: vi.fn().mockResolvedValue({}) },
          $queryRaw: vi.fn().mockResolvedValue([{ id: 3072n, quantity_reserved: '10.0000' }]),
          $executeRaw: executeRaw,
          stockReservation: {
            findUnique: vi
              .fn()
              .mockResolvedValueOnce({
                id: 1042n,
                lines: [
                  {
                    id: 630n,
                    inventoryItemId: 2n,
                    warehouseId: 1267n,
                    quantityReserved: '10.0000',
                    quantityFulfilled: '0.0000',
                    quantityReleased: '0.0000',
                  },
                ],
              })
              .mockResolvedValueOnce({
                id: 1042n,
                lines: [
                  {
                    id: 630n,
                    quantityReserved: '10.0000',
                    quantityFulfilled: '10.0000',
                    quantityReleased: '0.0000',
                  },
                ],
              }),
            update: stockResUpdate,
          },
          stockReservationLine: { update: stockResLineUpdate },
          salesOrderLine: {
            update: salesOrderLineUpdate,
            findMany: vi.fn().mockResolvedValue([
              { id: 305n, orderedQuantity: '10.0000', fulfilledQuantity: '10.0000' },
            ]),
          },
          salesOrder: { update: salesOrderUpdate },
          shipmentStatusHistory: { create: vi.fn().mockResolvedValue({}) },
        };
        return cb(tx);
      });

      const res = await shipSvc.postGoodsIssueForShipment({
        companyId: '1',
        shipmentId: '701',
        idempotencyKey: 'gi-sync-1',
      });

      expect(res.alreadyPosted).toBe(false);
      expect(executeRaw).toHaveBeenCalledTimes(1);
      expect(stockResLineUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 630n },
          data: { quantityFulfilled: '10.0000' },
        })
      );
      expect(stockResUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 1042n },
          data: { status: 'FULFILLED' },
        })
      );
      expect(salesOrderLineUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 305n },
          data: {
            fulfilledQuantity: '10.0000',
            reservedQuantity: '0.0000',
          },
        })
      );
      expect(salesOrderUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 198n },
          data: {
            status: 'FULFILLED',
            fulfillmentStatus: 'FULFILLED',
          },
        })
      );
    });
  });

  describe('SalesFulfillmentService.fulfillSalesOrder avoids duplicate invoicing', () => {
    it('does not call createAndPostSalesInvoice when lines are already fully invoiced', async () => {
      const fulSvc = new SalesFulfillmentService();
      const createInvSpy = vi.spyOn(salesInvoiceService, 'createAndPostSalesInvoice');

      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          salesInvoice: { findUnique: vi.fn().mockResolvedValue(null) },
          inventoryTransaction: {
            findUnique: vi.fn().mockResolvedValue(null),
            create: vi.fn().mockResolvedValue({ id: 900n, transactionNumber: 'SI-900', status: 'SUBMITTED' }),
            update: vi.fn().mockResolvedValue({ id: 900n, transactionNumber: 'SI-900', status: 'POSTED' }),
          },
          salesOrder: {
            findUnique: vi.fn().mockResolvedValue({
              id: 198n,
              companyId: 1n,
              branchId: 1537n,
              customerId: 632n,
              orderNumber: 'SO-B1537-2026-000023',
              status: 'CONFIRMED',
              currencyId: 1,
              exchangeRate: '1.000000',
              salesChannelId: null,
              createdByEmployeeId: 2n,
              lines: [
                {
                  id: 305n,
                  inventoryItemId: 2n,
                  warehouseId: 1267n,
                  orderedQuantity: '10.0000',
                  fulfilledQuantity: '0.0000',
                  reservedQuantity: '10.0000',
                  invoicedQuantity: '10.0000',
                  unitPrice: '16.0000',
                  discountPercent: '0.00',
                  taxRate: '14.00',
                  inventoryItem: { stockUomId: 1n },
                },
              ],
            }),
            update: vi.fn().mockResolvedValue({}),
            findUniqueOrThrow: vi.fn().mockResolvedValue({
              id: 198n,
              companyId: 1n,
              branchId: 1537n,
              customerId: 632n,
              orderNumber: 'SO-B1537-2026-000023',
              orderDate: new Date(),
              status: 'FULFILLED',
              fulfillmentStatus: 'FULFILLED',
              paymentStatus: 'PAID',
              currencyId: 1,
              exchangeRate: '1.000000',
              subtotal: '160.0000',
              discountTotal: '0.0000',
              taxTotal: '22.4000',
              grandTotal: '182.4000',
              createdAt: new Date(),
              lines: [],
              salesInvoices: [],
            }),
          },
          stockReservation: {
            findFirst: vi.fn().mockResolvedValue(null),
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          },
          salesOrderLine: {
            update: vi.fn().mockResolvedValue({}),
            findMany: vi.fn().mockResolvedValue([
              { id: 305n, orderedQuantity: '10.0000', fulfilledQuantity: '10.0000' },
            ]),
          },
          warehouse: { findFirst: vi.fn().mockResolvedValue(null) },
          inventoryTransactionLine: { create: vi.fn().mockResolvedValue({ id: 1n }) },
          inventoryLedgerEntry: { create: vi.fn().mockResolvedValue({ id: 1n }) },
          eventOutbox: { create: vi.fn().mockResolvedValue({}) },
          $queryRaw: vi
            .fn()
            .mockResolvedValueOnce([{ id: 3072n, quantity_reserved: '10.0000' }])
            .mockResolvedValueOnce([
              { id: 3072n, quantity_on_hand: '150.0000', quantity_reserved: '0.0000', is_negative_override: false, version: 1 },
            ]),
          $executeRaw: vi.fn().mockResolvedValue(1),
        };
        return cb(tx);
      });

      const res = await fulSvc.fulfillSalesOrder({
        salesOrderId: '198',
        generateInvoice: true,
        idempotencyKey: 'fulfill-no-dup-inv-1',
        fulfillments: [
          {
            salesOrderLineId: '305',
            warehouseId: '1267',
            fulfillQuantity: '10.0000',
          },
        ],
      });

      expect(createInvSpy).not.toHaveBeenCalled();
      expect(res.invoice).toBeNull();
      expect(res.order.status).toBe('FULFILLED');
    });
  });
});

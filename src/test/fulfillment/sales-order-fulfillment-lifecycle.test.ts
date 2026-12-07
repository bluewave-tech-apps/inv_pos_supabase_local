import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { StockReservationsService as StockBalanceReservationsService } from '@/modules/stock-balance/services/stock-reservations.service';
import { StockReservationsService as InventoryReservationsService } from '@/modules/inventory/services/stock-reservations.service';
import { FulfillmentAllocationService } from '@/modules/fulfillment/services/fulfillment-allocation.service';
import { ShipmentOrchestrationService } from '@/modules/fulfillment/services/shipment-orchestration.service';
import { stockReservationsService } from '@/modules/inventory/services/stock-reservations.service';
import { SalesFulfillmentService } from '@/modules/sales/services/sales-fulfillment.service';
import { salesInvoiceService, SalesInvoiceService } from '@/modules/sales/services/sales-invoice.service';
import { salesCreditService } from '@/modules/sales/services/sales-credit.service';
import { salesPolicyService } from '@/modules/sales/services/sales-policy.service';
import { documentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { transactionPostingEngine } from '@/modules/transactions/services/transaction-posting-engine.service';
import { transactionAuditService } from '@/modules/transactions/services/transaction-audit.service';
import { salesAuditService } from '@/modules/sales/services/sales-audit.service';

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
        forceCrossBranchApproval: false,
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
      const shipmentStatusHistoryCreate = vi.fn().mockResolvedValue({});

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
          shipmentStatusHistory: { create: shipmentStatusHistoryCreate },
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
      expect(shipmentStatusHistoryCreate).toHaveBeenCalledWith({
        data: {
          companyId: 1n,
          shipmentId: 701n,
          previousStatus: 'DRAFT',
          newStatus: 'READY_FOR_DISPATCH',
          changedByEmployeeId: null,
          externalEventId: null,
          reason: 'Goods Issue posted (TX #9905)',
        },
      });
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

  describe('FulfillmentAllocationService over-allocation & reservation safety guards', () => {
    it('blocks duplicate/over-allocation when active fulfillments already cover remaining quantity', async () => {
      const allocSvc = new FulfillmentAllocationService();

      vi.spyOn(prisma.salesOrder, 'findFirst').mockResolvedValueOnce({
        id: 203n,
        companyId: 1n,
        branchId: 1537n,
        orderNumber: 'SO-B1537-2026-000001',
        status: 'PARTIALLY_FULFILLED',
        shippingAddressId: null,
        lines: [
          {
            id: 312n,
            inventoryItemId: 452n,
            warehouseId: 1267n,
            orderedQuantity: '5.0000',
            fulfilledQuantity: '0.0000',
            unitOfMeasureId: 1n,
            inventoryItem: { stockUomId: 1n },
          },
        ],
      } as any);

      vi.spyOn(documentSequenceService, 'nextNumber').mockResolvedValueOnce('FUL-B1537-2026-000099');
      vi.spyOn(prisma.warehouse, 'findUnique').mockResolvedValueOnce({
        id: 1267n,
        warehouseType: { code: 'BRANCH' },
      } as any);

      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([]),
          salesOrderLine: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: 312n,
                inventoryItemId: 452n,
                orderedQuantity: '5.0000',
                fulfilledQuantity: '0.0000',
              },
            ]),
          },
          fulfillment: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: 7n,
                status: 'RESERVED',
                lines: [
                  {
                    salesOrderLineId: 312n,
                    requestedQuantity: '5.0000',
                    issuedQuantity: '0.0000',
                    cancelledQuantity: '0.0000',
                  },
                ],
              },
            ]),
            create: vi.fn(),
          },
        };
        return cb(tx);
      });

      await expect(
        allocSvc.createFulfillmentFromOrder({
          companyId: '1',
          salesOrderId: '203',
          warehouseId: '1267',
          priority: 'NORMAL',
          allowPartial: true,
          lines: [
            {
              salesOrderLineId: '312',
              inventoryItemId: '452',
              requestedQuantity: 5,
              unitOfMeasureId: '1',
            },
          ],
        })
      ).rejects.toThrow(/Over-allocation blocked/i);
    });

    it('rejects non-fulfillable virtual TRANSIT warehouses in createFulfillmentFromOrder', async () => {
      const allocSvc = new FulfillmentAllocationService();

      vi.spyOn(prisma.salesOrder, 'findFirst').mockResolvedValueOnce({
        id: 203n,
        companyId: 1n,
        branchId: 1537n,
        orderNumber: 'SO-B1537-2026-000001',
        status: 'CONFIRMED',
        shippingAddressId: null,
        lines: [
          {
            id: 312n,
            inventoryItemId: 452n,
            warehouseId: 1267n,
            orderedQuantity: '5.0000',
            fulfilledQuantity: '0.0000',
            unitOfMeasureId: 1n,
            inventoryItem: { stockUomId: 1n },
          },
        ],
      } as any);

      vi.spyOn(documentSequenceService, 'nextNumber').mockResolvedValueOnce('FUL-B1537-2026-000100');
      vi.spyOn(prisma.warehouse, 'findUnique').mockResolvedValueOnce({
        id: 1354n,
        name: 'Company-Wide Virtual Transit Warehouse',
        warehouseType: { code: 'TRANSIT' },
      } as any);

      await expect(
        allocSvc.createFulfillmentFromOrder({
          companyId: '1',
          salesOrderId: '203',
          warehouseId: '1354',
          priority: 'NORMAL',
          allowPartial: true,
          lines: [
            {
              salesOrderLineId: '312',
              inventoryItemId: '452',
              requestedQuantity: 5,
              unitOfMeasureId: '1',
            },
          ],
        })
      ).rejects.toThrow(/cannot be used for customer order fulfillment/i);
    });

    it('deducts quantities claimed by other active fulfillments when reusing SALES_ORDER reservation', async () => {
      const allocSvc = new FulfillmentAllocationService();
      const createSpy = vi.spyOn(stockReservationsService, 'createReservation');

      vi.spyOn(prisma.fulfillment, 'findFirst').mockResolvedValueOnce({
        id: 502n,
        companyId: 1n,
        branchId: 10n,
        warehouseId: 1267n,
        fulfillmentNumber: 'FUL-2026-0002',
        status: 'PENDING_ALLOCATION',
        crossBranchApproved: false,
        salesOrder: { branchId: 10n, orderNumber: 'SO-B1537-2026-000023' },
        lines: [
          {
            id: 602n,
            inventoryItemId: 2n,
            requestedQuantity: '4.0000',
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

      // Another active fulfillment already claimed 7 of the 10 reserved units (leaving only 3)
      vi.spyOn(prisma.fulfillmentLineItem, 'findMany').mockResolvedValueOnce([
        {
          id: 601n,
          fulfillmentId: 501n,
          inventoryItemId: 2n,
          reservedQuantity: '7.0000',
          issuedQuantity: '0.0000',
          cancelledQuantity: '0.0000',
        },
      ] as any);

      const fulLineUpdate = vi.fn().mockResolvedValue({});
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          fulfillmentLineItem: { update: fulLineUpdate },
          fulfillment: { update: vi.fn().mockResolvedValue({}) },
          fulfillmentStatusHistory: { create: vi.fn().mockResolvedValue({}) },
        };
        return cb(tx);
      });

      const res = await allocSvc.allocateFulfillment({
        companyId: '1',
        fulfillmentId: '502',
        targetWarehouseId: '1267',
        forceCrossBranchApproval: false,
        idempotencyKey: 'alloc-reuse-partial-1',
      });

      expect(createSpy).not.toHaveBeenCalled();
      expect(fulLineUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 602n },
          data: expect.objectContaining({
            stockReservationId: 1042n,
            reservedQuantity: '3.0000',
          }),
        })
      );
      expect(res.status).toBe('PARTIALLY_FULFILLED');
      expect(res.hasBackorders).toBe(true);
    });

    it('preserves SALES_ORDER reservation on cancelFulfillment while releasing FULFILLMENT-owned reservations', async () => {
      const allocSvc = new FulfillmentAllocationService();
      const releaseSpy = vi
        .spyOn(stockReservationsService, 'releaseReservation')
        .mockResolvedValue({} as any);

      vi.spyOn(prisma.fulfillment, 'findFirst').mockResolvedValueOnce({
        id: 7n,
        companyId: 1n,
        fulfillmentNumber: 'FUL-B1537-2026-000004',
        status: 'RESERVED',
        lines: [
          {
            id: 11n,
            inventoryItemId: 452n,
            stockReservationId: 1046n,
            requestedQuantity: '5.0000',
            issuedQuantity: '0.0000',
          },
          {
            id: 12n,
            inventoryItemId: 453n,
            stockReservationId: 2001n,
            requestedQuantity: '3.0000',
            issuedQuantity: '0.0000',
          },
        ],
      } as any);

      vi.spyOn(prisma.stockReservation, 'findMany').mockResolvedValueOnce([
        { id: 1046n, referenceType: 'SALES_ORDER' },
        { id: 2001n, referenceType: 'FULFILLMENT' },
      ] as any);
      vi.spyOn(prisma.fulfillmentLineItem, 'findMany').mockResolvedValueOnce([] as any);

      const lineUpdate = vi.fn().mockResolvedValue({});
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          fulfillmentLineItem: { update: lineUpdate },
          fulfillment: {
            update: vi.fn().mockResolvedValue({
              id: 7n,
              companyId: 1n,
              branchId: 1537n,
              warehouseId: 1267n,
              salesOrderId: 203n,
              fulfillmentNumber: 'FUL-B1537-2026-000004',
              status: 'CANCELLED',
              priority: 'HIGH',
              crossBranchApproved: false,
              createdAt: new Date(),
              updatedAt: new Date(),
              lines: [],
            }),
          },
          fulfillmentStatusHistory: { create: vi.fn().mockResolvedValue({}) },
        };
        return cb(tx);
      });

      await allocSvc.cancelFulfillment({
        companyId: '1',
        fulfillmentId: '7',
        reason: 'Supervisor cancellation test',
      });

      // Only 2001 (FULFILLMENT-owned) should be released; 1046 (SALES_ORDER-owned) must remain untouched
      expect(releaseSpy).toHaveBeenCalledTimes(1);
      expect(releaseSpy).toHaveBeenCalledWith(
        expect.objectContaining({ reservationId: '2001' }),
        undefined
      );
      expect(lineUpdate).toHaveBeenCalledTimes(2);
    });
  });

  describe('SalesInvoiceService credit governance & invoicedQuantity sync', () => {
    const baseDraftInvoice = {
      id: 290n,
      companyId: 1n,
      branchId: 1537n,
      warehouseId: 1267n,
      salesOrderId: 203n,
      customerId: 665n,
      invoiceNumber: 'INV-B1537-2026-000099',
      invoiceDate: new Date(),
      status: 'DRAFT',
      paymentStatus: 'UNPAID',
      currencyId: 1,
      exchangeRate: '1.000000',
      subtotal: '2500.0000',
      discountAmount: '0.0000',
      taxAmount: '350.0000',
      grandTotal: '2850.0000',
      paidAmount: '0.0000',
      outstandingAmount: '2850.0000',
      cashierEmployeeId: 2n,
      customer: { id: 665n, name: 'ahmed koko' },
      branch: { id: 1537n, name: 'Suez branch' },
      warehouse: { id: 1267n, name: 'suez main warehouse' },
      salesOrder: {
        id: 203n,
        orderNumber: 'SO-B1537-2026-000001',
        salesChannelId: null,
        salesTypeId: null,
        isCreditHold: false,
        creditHoldReason: null,
      },
      lines: [],
      allocations: [],
      paymentAllocations: [],
    };

    it('blocks issueInvoice when projected exposure exceeds customer creditLimit and allows when CREDIT_LIMIT_OVERRIDE is approved', async () => {
      const invSvc = new SalesInvoiceService();

      vi.spyOn(salesPolicyService, 'resolveEffectivePolicy').mockResolvedValue({
        salesTypeCode: null,
        requiresCreditCheck: false,
      } as any);
      vi.spyOn(salesCreditService, 'calculateCreditExposure').mockResolvedValue({
        creditLimit: '2000.0000',
        totalExposure: '0.0000',
        isCreditHold: false,
        creditHoldReason: null,
      } as any);

      // 1. No override -> blocked
      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([]),
          salesInvoice: {
            findUnique: vi.fn().mockResolvedValue(baseDraftInvoice),
            update: vi.fn(),
          },
          salesOrderApproval: { findFirst: vi.fn().mockResolvedValue(null) },
          customerCreditHold: { findFirst: vi.fn().mockResolvedValue(null) },
        };
        return cb(tx);
      });

      await expect(invSvc.issueInvoice('290')).rejects.toThrow(/CREDIT_LIMIT_EXCEEDED/i);

      // 2. Approved CREDIT_LIMIT_OVERRIDE -> succeeds
      vi.spyOn(salesAuditService, 'recordInTx').mockResolvedValueOnce(undefined as any);
      const invoiceUpdate = vi.fn().mockResolvedValue({
        ...baseDraftInvoice,
        status: 'POSTED',
        postedAt: new Date(),
      });
      const customerUpdate = vi.fn().mockResolvedValue({});

      vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: any) => {
        const tx = {
          $queryRaw: vi.fn().mockResolvedValue([]),
          salesInvoice: {
            findUnique: vi.fn().mockResolvedValue(baseDraftInvoice),
            update: invoiceUpdate,
          },
          salesOrderApproval: {
            findFirst: vi.fn().mockResolvedValue({ id: 1n, status: 'APPROVED' }),
          },
          customerCreditHold: { findFirst: vi.fn().mockResolvedValue(null) },
          customer: { update: customerUpdate },
        };
        return cb(tx);
      });

      const posted = await invSvc.issueInvoice('290');
      expect(posted.status).toBe('POSTED');
      expect(invoiceUpdate).toHaveBeenCalledTimes(1);
      expect(customerUpdate).toHaveBeenCalledTimes(1);
    });

    it('updates salesOrderLine.invoicedQuantity and creates salesInvoiceAllocation in createAndPostSalesInvoice', async () => {
      const invSvc = new SalesInvoiceService();

      vi.spyOn(documentSequenceService, 'generateDocumentNumber').mockResolvedValueOnce({
        documentNumber: 'INV-B1537-2026-000555',
      } as any);
      vi.spyOn(transactionPostingEngine, 'postSalesIssue').mockResolvedValueOnce({
        transactionId: '999',
      } as any);
      vi.spyOn(transactionPostingEngine, 'publishOutboxEvent').mockResolvedValueOnce(undefined as any);
      vi.spyOn(transactionAuditService, 'logEvent').mockResolvedValueOnce(undefined as any);

      const allocCreate = vi.fn().mockResolvedValue({});
      const soLineUpdate = vi.fn().mockResolvedValue({});

      const fakeTx: any = {
        salesInvoice: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({
            id: 555n,
            invoiceNumber: 'INV-B1537-2026-000555',
            lines: [{ id: 888n }],
          }),
          update: vi.fn().mockResolvedValue({
            id: 555n,
            companyId: 1n,
            branchId: 1537n,
            warehouseId: 1267n,
            salesOrderId: 203n,
            customerId: 665n,
            invoiceNumber: 'INV-B1537-2026-000555',
            invoiceDate: new Date(),
            status: 'POSTED',
            paymentStatus: 'UNPAID',
            currencyId: 1,
            exchangeRate: '1.000000',
            subtotal: '600.0000',
            discountAmount: '0.0000',
            taxAmount: '84.0000',
            grandTotal: '684.0000',
            paidAmount: '0.0000',
            outstandingAmount: '684.0000',
            inventoryTransactionId: 999n,
            customer: { id: 665n, name: 'ahmed koko' },
            branch: { id: 1537n, name: 'Suez branch' },
            warehouse: { id: 1267n, name: 'suez main warehouse' },
            lines: [],
            paymentAllocations: [],
          }),
        },
        branch: {
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: 1537n,
            companyId: 1n,
            company: { defaultCurrencyId: 1 },
          }),
        },
        customer: {
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: 665n,
            name: 'ahmed koko',
            creditLimit: '2000.0000',
            currentBalance: '0.0000',
          }),
          update: vi.fn().mockResolvedValue({}),
        },
        salesOrderApproval: { findFirst: vi.fn().mockResolvedValue(null) },
        customerCreditHold: { findFirst: vi.fn().mockResolvedValue(null) },
        salesOrder: {
          findUnique: vi.fn().mockResolvedValue({
            id: 203n,
            salesChannel: 'B2B_WHOLESALE',
            salesChannelId: null,
            lines: [
              {
                id: 311n,
                inventoryItemId: 451n,
                warehouseId: 1267n,
                priceListId: null,
                priceListVersionId: null,
                pricingSnapshot: null,
              },
            ],
          }),
        },
        salesInvoiceAllocation: { create: allocCreate },
        salesOrderLine: { update: soLineUpdate },
      };

      await invSvc.createAndPostSalesInvoice(
        {
          companyId: '1',
          customerId: '665',
          branchId: '1537',
          warehouseId: '1267',
          currencyId: 1,
          exchangeRate: '1.000000',
          salesOrderId: '203',
          applyPromotions: false,
          idempotencyKey: 'test-sync-invoiced-qty-1',
          items: [
            {
              inventoryItemId: '451',
              warehouseId: '1267',
              quantity: '5.0000',
              unitOfMeasureId: '1',
              unitPrice: '120.0000',
              discountAmount: '0.0000',
              taxAmount: '84.0000',
            },
          ],
        },
        '2',
        fakeTx
      );

      expect(allocCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            salesInvoiceId: 555n,
            salesInvoiceLineId: 888n,
            salesOrderId: 203n,
            salesOrderLineId: 311n,
          }),
        })
      );
      expect(soLineUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 311n },
          data: {
            invoicedQuantity: {
              increment: expect.anything(),
            },
          },
        })
      );
    });
  });
});

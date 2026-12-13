/**
 * Fleetbase Integration Server Functions Unit Tests
 * Feature: 020-fulfillment-shipment-management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireAuthenticatedContext: vi.fn(),
  shipmentFindFirst: vi.fn(),
  employeeFindFirst: vi.fn(),
  postGoodsIssueForShipment: vi.fn(),
  syncShipmentToFleetbase: vi.fn(),
}));

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validatorSchemaOrFn:
      | ((input: unknown) => unknown)
      | { parse: (input: unknown) => unknown }
      | undefined;

    const builder = {
      validator(
        validator:
          | ((input: unknown) => unknown)
          | { parse: (input: unknown) => unknown }
      ) {
        validatorSchemaOrFn = validator;
        return builder;
      },
      handler(fn: (ctx: { data: any }) => Promise<unknown>) {
        return async (opts?: { data?: unknown }) => {
          const data = validatorSchemaOrFn
            ? typeof validatorSchemaOrFn === 'function'
              ? validatorSchemaOrFn(opts?.data)
              : validatorSchemaOrFn.parse(opts?.data)
            : opts?.data;
          return fn({ data });
        };
      },
    };
    return builder;
  },
}));

vi.mock('@/modules/auth/services/request-guard.server', () => ({
  requireAuthenticatedContext: mocks.requireAuthenticatedContext,
}));

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    shipment: {
      findFirst: mocks.shipmentFindFirst,
    },
    employee: {
      findFirst: mocks.employeeFindFirst,
    },
  },
}));

vi.mock('@/modules/fulfillment/services/shipment-orchestration.service', () => ({
  shipmentOrchestrationService: {
    postGoodsIssueForShipment: mocks.postGoodsIssueForShipment,
  },
}));

vi.mock('@/modules/fulfillment/services/fleetbase-adapter.service', () => ({
  fleetbaseAdapterService: {
    syncShipmentToFleetbase: mocks.syncShipmentToFleetbase,
  },
}));

import { approveAndDispatchToFleetbaseFn } from '@/modules/fulfillment/api/fleetbase-integration.server';

describe('Fleetbase Integration Server Functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuthenticatedContext.mockResolvedValue({
      authUserId: '00000000-0000-0000-0000-000000000001',
      employeeId: 2n,
      companyId: 1n,
      primaryBranchId: 10n,
      email: 'dispatcher@example.com',
    });
  });

  describe('approveAndDispatchToFleetbaseFn', () => {
    it('uses authenticated context, posts Goods Issue when missing, syncs to Fleetbase, and does not query prisma.employee.findFirst', async () => {
      mocks.shipmentFindFirst.mockResolvedValue({
        id: 505n,
        companyId: 1n,
        shipmentNumber: 'SHP-505',
        goodsIssueTransactionId: null,
      });
      mocks.postGoodsIssueForShipment.mockResolvedValue({
        transactionId: '9001',
        alreadyPosted: false,
      });
      mocks.syncShipmentToFleetbase.mockResolvedValue({
        success: true,
        fleetbaseOrderId: 'order_123',
        trackingNumber: 'TRK-505',
      });

      const result = await approveAndDispatchToFleetbaseFn({
        data: {
          data: {
            companyId: '999', // spoofed client companyId must be ignored
            shipmentId: '505',
            orderConfigId: 'order_config_transport',
            fleetbaseCustomerId: 'contact_cust_1',
            fleetbaseCustomerName: 'Masar Shipping',
            serviceType: 'transport',
            serviceRateId: 'service_revatpy5i8',
            serviceRateName: 'suez-parcel-rates',
            serviceQuoteId: 'quote_bp4w1xhcx5',
            quotedAmountMajor: 50,
            quotedCurrency: 'EGP',
            pickupPlaceId: 'plc_origin',
            dropoffPlaceId: 'plc_dest',
            notes: 'Handle with care',
            autoDispatch: true,
          },
          actorEmployeeId: '888', // spoofed client actorEmployeeId must be ignored
        },
      });

      expect(mocks.requireAuthenticatedContext).toHaveBeenCalledTimes(1);
      expect(mocks.employeeFindFirst).not.toHaveBeenCalled();
      expect(mocks.shipmentFindFirst).toHaveBeenCalledWith({
        where: { id: 505n, companyId: 1n },
      });
      expect(mocks.postGoodsIssueForShipment).toHaveBeenCalledWith(
        {
          companyId: '1',
          shipmentId: '505',
          idempotencyKey: expect.stringMatching(/^GI-FLB-505-\d+$/),
        },
        '2'
      );
      expect(mocks.syncShipmentToFleetbase).toHaveBeenCalledWith({
        companyId: '1',
        shipmentId: '505',
        orderConfigId: 'order_config_transport',
        fleetbaseCustomerId: 'contact_cust_1',
        fleetbaseCustomerName: 'Masar Shipping',
        pickupPlaceId: 'plc_origin',
        dropoffPlaceId: 'plc_dest',
        notes: 'Handle with care',
        autoDispatch: true,
        serviceType: 'transport',
        serviceRateId: 'service_revatpy5i8',
        serviceRateName: 'suez-parcel-rates',
        serviceQuoteId: 'quote_bp4w1xhcx5',
        quotedAmountMajor: 50,
        quotedCurrency: 'EGP',
      });
      expect(result).toEqual({
        success: true,
        fleetbaseOrderId: 'order_123',
        trackingNumber: 'TRK-505',
      });
    });

    it('skips Goods Issue posting when goodsIssueTransactionId is already set', async () => {
      mocks.shipmentFindFirst.mockResolvedValue({
        id: 506n,
        companyId: 1n,
        shipmentNumber: 'SHP-506',
        goodsIssueTransactionId: 777n,
      });
      mocks.syncShipmentToFleetbase.mockResolvedValue({
        success: true,
        fleetbaseOrderId: 'order_456',
      });

      await approveAndDispatchToFleetbaseFn({
        data: {
          data: {
            companyId: '1',
            shipmentId: '506',
            orderConfigId: 'order_config_transport',
            fleetbaseCustomerId: 'contact_cust_2',
            autoDispatch: false,
          },
        },
      });

      expect(mocks.employeeFindFirst).not.toHaveBeenCalled();
      expect(mocks.postGoodsIssueForShipment).not.toHaveBeenCalled();
      expect(mocks.syncShipmentToFleetbase).toHaveBeenCalledWith({
        companyId: '1',
        shipmentId: '506',
        orderConfigId: 'order_config_transport',
        fleetbaseCustomerId: 'contact_cust_2',
        fleetbaseCustomerName: undefined,
        pickupPlaceId: undefined,
        dropoffPlaceId: undefined,
        notes: undefined,
        autoDispatch: false,
        serviceType: 'transport',
        serviceRateId: undefined,
        serviceRateName: undefined,
        serviceQuoteId: undefined,
        quotedAmountMajor: undefined,
        quotedCurrency: undefined,
      });
    });

    it('rejects dispatch when fleetbaseCustomerId is missing', async () => {
      await expect(
        approveAndDispatchToFleetbaseFn({
          data: {
            data: {
              companyId: '1',
              shipmentId: '506',
              orderConfigId: 'order_config_transport',
              fleetbaseCustomerId: '',
              autoDispatch: true,
            },
          },
        })
      ).rejects.toThrow(/Active Fleetbase customer is required/i);

      expect(mocks.syncShipmentToFleetbase).not.toHaveBeenCalled();
    });

    it('throws when shipment is not found for the authenticated company', async () => {
      mocks.shipmentFindFirst.mockResolvedValue(null);

      await expect(
        approveAndDispatchToFleetbaseFn({
          data: {
            data: {
              companyId: '1',
              shipmentId: '999',
              orderConfigId: 'order_config_transport',
              fleetbaseCustomerId: 'contact_cust_1',
              autoDispatch: true,
            },
          },
        })
      ).rejects.toThrow('Shipment #999 not found.');

      expect(mocks.employeeFindFirst).not.toHaveBeenCalled();
      expect(mocks.postGoodsIssueForShipment).not.toHaveBeenCalled();
      expect(mocks.syncShipmentToFleetbase).not.toHaveBeenCalled();
    });
  });
});

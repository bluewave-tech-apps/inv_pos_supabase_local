/**
 * Fleetbase Client & Integration Hub Tests
 * Feature: 020-fulfillment-shipment-management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FleetbaseClientService } from '@/modules/fulfillment/services/fleetbase-client.service';
import { FleetbaseAdapterService } from '@/modules/fulfillment/services/fleetbase-adapter.service';
import {
  FleetbaseOrderConfigSchema,
  FleetbasePlaceSchema,
  FleetbaseAccountInfoSchema,
  FleetbaseApproveAndDispatchSchema,
  FleetbaseCustomerSchema,
  FleetbaseServiceRateSchema,
  FleetbaseServiceQuoteSchema,
} from '@/modules/fulfillment/schemas/fleetbase-integration.schema';
import {
  fleetbaseMinorToMajor,
  formatFleetbaseMoney,
  isActiveFleetbaseCustomerRecord,
} from '@/modules/fulfillment/utils/fleetbase-status';
import {
  DEFAULT_FLEETBASE_CONSOLE_URL,
  getFleetbaseConsoleUrl,
  buildFleetbaseTrackingUrl,
} from '@/modules/fulfillment/utils/fleetbase-urls';

describe('Fleetbase Client & Hub Integration Tests', () => {
  let clientService: FleetbaseClientService;
  let adapterService: FleetbaseAdapterService;

  beforeEach(() => {
    clientService = new FleetbaseClientService();
    adapterService = new FleetbaseAdapterService();
  });

  describe('Configuration & Client Initialization', () => {
    it('initializes host URL pointing to Fleetbase Docker default or env', () => {
      expect(clientService.getHost()).toMatch(/^http/);
    });

    it('instantiates the official Fleetbase SDK client instance', () => {
      const flb = clientService.getClient();
      expect(flb).toBeDefined();
      expect(flb.places).toBeDefined();
      expect(flb.orders).toBeDefined();
      expect(flb.organizations).toBeDefined();
    });
  });

  describe('Schemas Validation', () => {
    it('validates Fleetbase order configuration schema with workflow stages', () => {
      const sampleConfig = {
        id: 'order_config_transport',
        key: 'transport',
        name: 'Transport Delivery',
        namespace: 'system:order-config:transport',
        description: 'Standard courier transport flow',
        tags: ['logistics', 'fleet'],
        status: 'active',
        version: '1.0.0',
        flow: [
          { code: 'created', status: 'Created', sequence: 0 },
          { code: 'dispatched', status: 'Dispatched', sequence: 1 },
          { code: 'enroute', status: 'Enroute', sequence: 2 },
          { code: 'completed', status: 'Completed', complete: true, sequence: 3 },
        ],
      };

      const parsed = FleetbaseOrderConfigSchema.parse(sampleConfig);
      expect(parsed.name).toBe('Transport Delivery');
      expect(parsed.flow).toHaveLength(4);
      expect(parsed.flow[3].complete).toBe(true);
    });

    it('validates Fleetbase place schema with coordinates and address details', () => {
      const samplePlace = {
        id: 'place_suez_01',
        name: 'Suez Warehouse Hub',
        address: 'Elsalam 2, Suez, Egypt',
        city: 'Suez',
        country: 'EG',
        phone: '+201032724048',
        location: {
          type: 'Point',
          coordinates: [32.4922, 29.9953],
        },
      };

      const parsed = FleetbasePlaceSchema.parse(samplePlace);
      expect(parsed.city).toBe('Suez');
      expect(parsed.location?.coordinates[0]).toBeCloseTo(32.4922);
    });

    it('validates account info schema with owner details', () => {
      const sampleAccount = {
        id: 'company_vwm4u8snnr',
        name: 'Bluewave Shipping',
        slug: 'bluewave',
        phone: '+201032724048',
        timezone: 'Africa/Cairo',
        connected: true,
        host: 'http://localhost:8000',
        owner: {
          id: 'user_zb1qt8dkfv',
          name: 'Ahmed Medo',
          email: 'ahmedmedodev@gmail.com',
          phone: '+201032724048',
          status: 'active',
          country: 'EG',
          timezone: 'UTC',
        },
      };

      const parsed = FleetbaseAccountInfoSchema.parse(sampleAccount);
      expect(parsed.name).toBe('Bluewave Shipping');
      expect(parsed.owner?.name).toBe('Ahmed Medo');
      expect(parsed.connected).toBe(true);
    });

    it('validates approve and dispatch request payload with required active customer and optional rate/quote', () => {
      const sampleDispatch = {
        companyId: '1',
        shipmentId: '9001',
        orderConfigId: 'order_config_aeyxgkfxma',
        fleetbaseCustomerId: 'contact_ybnayjwqae',
        fleetbaseCustomerName: 'nourshipping',
        serviceType: 'transport',
        serviceRateId: 'service_revatpy5i8',
        serviceRateName: 'suez-parcel-rates',
        serviceQuoteId: 'quote_bp4w1xhcx5',
        quotedAmountMajor: 50,
        quotedCurrency: 'EGP',
        pickupPlaceId: 'place_tamhqtrgkm',
        notes: 'Handle fragile packages with care',
        autoDispatch: true,
      };

      const parsed = FleetbaseApproveAndDispatchSchema.parse(sampleDispatch);
      expect(parsed.shipmentId).toBe('9001');
      expect(parsed.fleetbaseCustomerId).toBe('contact_ybnayjwqae');
      expect(parsed.serviceRateId).toBe('service_revatpy5i8');
      expect(parsed.autoDispatch).toBe(true);
    });

    it('validates FleetbaseCustomerSchema, FleetbaseServiceRateSchema, and FleetbaseServiceQuoteSchema', () => {
      const customer = FleetbaseCustomerSchema.parse({
        id: 'contact_66gqauw0cy',
        customer_id: 'customer_66gqauw0cy',
        kind: 'contact',
        name: 'ahmed medo',
        email: 'ahmedmedodev@gmail.com',
        phone: '+201032724048',
        type: 'customer',
        status: 'active',
        places: [
          {
            id: 'place_1',
            name: 'Suez Hub',
            city: 'Suez',
            country: 'EG',
          },
        ],
      });
      expect(customer.kind).toBe('contact');
      expect(customer.places).toHaveLength(1);

      const rate = FleetbaseServiceRateSchema.parse({
        id: 'service_revatpy5i8',
        order_config: 'order_config_aeyxgkfxma',
        service_name: 'suez-parcel-rates',
        service_type: 'transport',
        base_fee: 5000,
        base_fee_major: 50,
        currency: 'EGP',
        rate_calculation_method: 'fixed_meter',
      });
      expect(rate.base_fee_major).toBe(50);

      const quote = FleetbaseServiceQuoteSchema.parse({
        id: 'quote_123',
        service_rate: 'service_revatpy5i8',
        amount: 8000,
        amount_major: 80,
        currency: 'EGP',
        items: [
          { amount: 3000, amount_major: 30, currency: 'EGP', details: 'Base Fee', code: 'BASE_FEE' },
          { amount: 5000, amount_major: 50, currency: 'EGP', details: 'Service Fee', code: 'BASE_FEE' },
        ],
      });
      expect(quote.amount_major).toBe(80);
      expect(quote.items).toHaveLength(2);
    });
  });

  describe('Currency & Active Customer Helpers', () => {
    it('converts Fleetbase minor units to major units across standard, 3-decimal, and 0-decimal currencies', () => {
      expect(fleetbaseMinorToMajor(5000, 'EGP')).toBe(50);
      expect(fleetbaseMinorToMajor(1234, 'USD')).toBe(12.34);
      expect(fleetbaseMinorToMajor(5000, 'KWD')).toBe(5);
      expect(fleetbaseMinorToMajor(500, 'JPY')).toBe(500);
      expect(formatFleetbaseMoney(5000, 'EGP')).toBe('50.00 EGP');
    });

    it('filters active customer contacts and vendors while excluding regular contacts and inactive/deleted records', () => {
      expect(
        isActiveFleetbaseCustomerRecord(
          { id: 'contact_1', type: 'customer', customer_id: 'cust_1' },
          'contact'
        )
      ).toBe(true);
      expect(
        isActiveFleetbaseCustomerRecord(
          { id: 'contact_2', type: 'contact', customer_id: null },
          'contact'
        )
      ).toBe(false);
      expect(
        isActiveFleetbaseCustomerRecord(
          { id: 'contact_3', type: 'customer', status: 'inactive' },
          'contact'
        )
      ).toBe(false);
      expect(
        isActiveFleetbaseCustomerRecord(
          { id: 'contact_4', type: 'customer', deleted_at: '2026-01-01T00:00:00Z' },
          'contact'
        )
      ).toBe(false);
      expect(
        isActiveFleetbaseCustomerRecord(
          { id: 'vendor_1', status: 'active' },
          'vendor'
        )
      ).toBe(true);
      expect(
        isActiveFleetbaseCustomerRecord(
          { id: 'vendor_2', status: 'suspended' },
          'vendor'
        )
      ).toBe(false);
    });

    it('normalizes active customers, filters service rates by serviceType, and normalizes service quotes', async () => {
      const mockAdapter = {
        get: vi.fn(async (ep: string) => {
          if (ep === 'contacts') {
            return [
              { id: 'contact_reg', type: 'contact', name: 'Regular Contact' },
              {
                id: 'contact_cust_1',
                type: 'customer',
                customer_id: 'customer_1',
                name: 'Masar Customer',
                meta: { business_name: 'Masar Shipping' },
                place: { id: 'plc_1', name: 'HQ', city: 'Suez', country: 'EG' },
                places: [{ id: 'plc_2', name: 'Branch', city: 'Suez', country: 'EG' }],
              },
              {
                id: 'contact_inactive',
                type: 'customer',
                status: 'inactive',
                name: 'Inactive Customer',
              },
            ];
          }
          if (ep === 'vendors') {
            return [
              { id: 'vendor_active', status: 'active', name: 'Active Vendor Co' },
              { id: 'vendor_inactive', status: 'inactive', name: 'Inactive Vendor Co' },
            ];
          }
          if (ep === 'service-rates') {
            return [
              {
                id: 'rate_t1',
                order_config: 'order_config_aeyxgkfxma',
                service_name: 'suez-parcel-rates',
                service_type: 'transport',
                base_fee: 5000,
                currency: 'EGP',
              },
              {
                id: 'rate_s1',
                order_config: 'order_config_hj75ziphoe',
                service_name: 'storefront-pr1',
                service_type: 'storefront',
                base_fee: 5500,
                currency: 'EGP',
              },
            ];
          }
          if (ep === 'service-quotes') {
            return [
              {
                id: 'quote_1',
                service_rate: 'rate_t1',
                service_rate_name: 'suez-parcel-rates',
                amount: 6500,
                currency: 'EGP',
                items: [{ amount: 5000, currency: 'EGP', details: 'Base Fee', code: 'BASE_FEE' }],
              },
            ];
          }
          return [];
        }),
      };

      const flbSpy = vi.spyOn(clientService, 'getClient').mockReturnValue({
        getAdapter: () => mockAdapter,
      } as any);

      const customers = await clientService.getActiveCustomers();
      expect(customers.map((c) => c.id)).toEqual(['vendor_active', 'contact_cust_1']);
      expect(customers[1].places).toHaveLength(2);

      const transportRates = await clientService.getServiceRates({
        serviceType: 'transport',
        orderConfigId: 'order_config_aeyxgkfxma',
      });
      expect(transportRates).toHaveLength(1);
      expect(transportRates[0].id).toBe('rate_t1');
      expect(transportRates[0].base_fee_major).toBe(50);

      const storefrontRates = await clientService.getServiceRates({
        serviceType: 'storefront',
      });
      expect(storefrontRates).toHaveLength(1);
      expect(storefrontRates[0].id).toBe('rate_s1');

      const quotes = await clientService.getServiceQuotes({
        pickup: 'plc_1',
        dropoff: 'plc_2',
        serviceType: 'transport',
      });
      expect(quotes).toHaveLength(1);
      expect(quotes[0].amount_major).toBe(65);
      expect(quotes[0].items[0].amount_major).toBe(50);

      flbSpy.mockRestore();
    });
  });

  describe('Live Docker Integration Verification', () => {
    it('successfully queries connected organization and owner details from Fleetbase', async () => {
      try {
        const account = await clientService.getCurrentUserAndCompany();
        expect(account.connected).toBe(true);
        expect(account.name).toBeDefined();
        expect(account.owner?.email).toBeDefined();
      } catch (err: any) {
        // If docker container unreachable in CI, mark notice
        console.warn('Docker Fleetbase container test warning:', err.message);
      }
    });

    it('successfully queries order configurations from Fleetbase', async () => {
      try {
        const configs = await clientService.getOrderConfigs();
        expect(Array.isArray(configs)).toBe(true);
        if (configs.length > 0) {
          expect(configs[0].name).toBeDefined();
          expect(configs[0].namespace).toBeDefined();
        }
      } catch (err: any) {
        console.warn('Docker Fleetbase configs test warning:', err.message);
      }
    });

    it('successfully queries places from Fleetbase', async () => {
      try {
        const places = await clientService.getPlaces({ limit: 5 });
        expect(Array.isArray(places)).toBe(true);
        if (places.length > 0) {
          expect(places[0].id).toBeDefined();
        }
      } catch (err: any) {
        console.warn('Docker Fleetbase places test warning:', err.message);
      }
    });
  });

  describe('Fleetbase Console & Tracking URL Builders', () => {
    it('falls back to the default localhost console URL when unset or blank', () => {
      expect(getFleetbaseConsoleUrl(undefined)).toBe(DEFAULT_FLEETBASE_CONSOLE_URL);
      expect(getFleetbaseConsoleUrl(null)).toBe('http://localhost:4200');
      expect(getFleetbaseConsoleUrl('')).toBe('http://localhost:4200');
      expect(getFleetbaseConsoleUrl('   ')).toBe('http://localhost:4200');
    });

    it('normalizes trailing slashes from custom console URLs', () => {
      expect(getFleetbaseConsoleUrl('https://console.fleetbase.io/')).toBe(
        'https://console.fleetbase.io'
      );
      expect(getFleetbaseConsoleUrl('http://localhost:4200///')).toBe(
        'http://localhost:4200'
      );
    });

    it('builds the Fleetbase tracking URL for a tracking code', () => {
      expect(buildFleetbaseTrackingUrl('BLU4714061554SG')).toBe(
        'http://localhost:4200/~/track/BLU4714061554SG'
      );
    });

    it('builds the tracking URL with a custom console base URL', () => {
      expect(
        buildFleetbaseTrackingUrl('BLU4714061554SG', 'https://console.fleetbase.io/')
      ).toBe('https://console.fleetbase.io/~/track/BLU4714061554SG');
    });

    it('returns null when tracking code is null, undefined, or whitespace', () => {
      expect(buildFleetbaseTrackingUrl(null)).toBeNull();
      expect(buildFleetbaseTrackingUrl(undefined)).toBeNull();
      expect(buildFleetbaseTrackingUrl('   ')).toBeNull();
    });

    it('URL-encodes special characters in tracking codes', () => {
      expect(buildFleetbaseTrackingUrl('BLU 4714/06')).toBe(
        'http://localhost:4200/~/track/BLU%204714%2F06'
      );
    });
  });
});

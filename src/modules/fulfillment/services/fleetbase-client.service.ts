/**
 * Fleetbase Client Factory & SDK Integration Service
 * Wraps @fleetbase/sdk with configured host, credentials, and typed accessors
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/services/fleetbase-client.service
 */

import 'dotenv/config';
import Fleetbase, { FleetbaseError } from '@fleetbase/sdk';
import type {
  FleetbaseAccountInfoDTO,
  FleetbaseOrderConfigDTO,
  FleetbasePlaceDTO,
  FleetbaseOrderSummaryDTO,
  FleetbaseCustomerDTO,
  FleetbaseServiceRateDTO,
  FleetbaseServiceQuoteDTO,
} from '../schemas/fleetbase-integration.schema';
import {
  extractFleetbaseTrackingCode,
  extractFleetbaseTrackingStatusLabel,
  extractGeoPoint,
  fleetbaseMinorToMajor,
  isActiveFleetbaseCustomerRecord,
} from '../utils/fleetbase-status';

export class FleetbaseClientService {
  private client: Fleetbase | null = null;
  private host: string;
  private apiKey: string;

  constructor() {
    const isProd = process.env.NODE_ENV === 'production';

    this.apiKey =
      process.env.FLEETBASE_KEY ||
      process.env.VITE_FLEETBASE_KEY ||
      (isProd ? '' : 'flb_live_gBXokpYJkjzDPRbyHHRa0IQ7jj1VqkMJ');

    this.host =
      process.env.FLEETBASE_HOST ||
      process.env.VITE_FLEETBASE_HOST ||
      (isProd ? 'https://api.fleetbase.io' : 'http://localhost:8000');
  }

  /**
   * Returns or initializes the singleton Fleetbase SDK client
   */
  getClient(): Fleetbase {
    if (!this.client) {
      if (!this.apiKey) {
        throw new Error(
          'Fleetbase API key is missing. Please configure FLEETBASE_KEY in your environment.'
        );
      }
      this.client = new Fleetbase(this.apiKey, {
        host: this.host,
      });
    }
    return this.client;
  }

  /**
   * Returns configured Fleetbase host URL
   */
  getHost(): string {
    return this.host;
  }

  /**
   * Fetches current organization and connected user profile
   */
  async getCurrentUserAndCompany(): Promise<FleetbaseAccountInfoDTO> {
    try {
      const flb = this.getClient();
      const org: any = await flb.organizations.current();

      const owner = org.owner || {};

      return {
        id: org.id || 'unknown_company',
        name: org.name || 'Fleetbase Organization',
        slug: org.slug || null,
        phone: org.phone || null,
        timezone: org.timezone || 'Africa/Cairo',
        logo_url: org.logo_url || null,
        connected: true,
        host: this.host,
        owner: {
          id: owner.id || 'unknown_user',
          name: owner.name || 'Fleetbase Operator',
          email: owner.email || 'operator@fleetbase.local',
          phone: owner.phone || null,
          username: owner.username || null,
          avatar_url: owner.avatar_url || null,
          status: owner.status || 'active',
          country: owner.country || 'EG',
          timezone: owner.timezone || 'UTC',
        },
      };
    } catch (err: any) {
      const message =
        err instanceof FleetbaseError
          ? `Fleetbase Error (${err.status || 500}): ${err.message}`
          : err?.message || 'Failed to connect to Fleetbase';
      throw new Error(`Fleetbase Connection Failed: ${message}`);
    }
  }

  /**
   * Fetches available order configurations & workflow definitions
   */
  async getOrderConfigs(): Promise<FleetbaseOrderConfigDTO[]> {
    try {
      const flb = this.getClient();
      const configs: any = await flb.getAdapter().get('order-configs');
      const list = Array.isArray(configs) ? configs : [];

      return list.map((item: any) => ({
        id: item.id,
        key: item.key || item.name?.toLowerCase() || 'transport',
        name: item.name || 'Default Order Config',
        namespace: item.namespace || `system:order-config:${item.key || 'transport'}`,
        description: item.description || null,
        tags: Array.isArray(item.tags) ? item.tags : [],
        status: item.status || 'active',
        version: item.version || '0.0.1',
        flow: Array.isArray(item.flow)
          ? item.flow.map((f: any, idx: number) => ({
              code: f.code || `step_${idx}`,
              status: f.status || f.code || 'Step',
              details: f.details || null,
              color: f.color || '#1f2937',
              complete: !!f.complete,
              pod_method: f.pod_method || null,
              require_pod: !!f.require_pod,
              sequence: f.sequence ?? idx,
              activities: Array.isArray(f.activities) ? f.activities : [],
            }))
          : [],
        created_at: item.created_at || null,
        updated_at: item.updated_at || null,
      }));
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to load order-configs:', err);
      return [];
    }
  }

  /**
   * Normalizes a raw Fleetbase Place record (or wrapped Resource) into FleetbasePlaceDTO
   */
  private normalizePlace(p: any): FleetbasePlaceDTO {
    const attrs = p?.attributes && typeof p.attributes === 'object' ? p.attributes : p || {};
    const geo = extractGeoPoint(attrs.location);
    const normalizedLocation = geo
      ? { type: 'Point', coordinates: [geo.longitude, geo.latitude] }
      : null;

    return {
      id: p?.id || attrs.id,
      name: attrs.name || null,
      address: attrs.address || attrs.street1 || 'No address line',
      street1: attrs.street1 || null,
      street2: attrs.street2 || null,
      building: attrs.building || null,
      district: attrs.district || null,
      neighborhood: attrs.neighborhood || null,
      city: attrs.city || null,
      province: attrs.province || null,
      postal_code: attrs.postal_code || null,
      country: attrs.country || null,
      phone: attrs.phone || null,
      avatar_url: attrs.avatar_url || null,
      location: normalizedLocation,
      type: attrs.type || 'place',
      created_at: attrs.created_at || null,
      updated_at: attrs.updated_at || null,
    };
  }

  /**
   * Retrieves places / internal addresses from Fleetbase
   */
  async getPlaces(query: Record<string, any> = {}): Promise<FleetbasePlaceDTO[]> {
    try {
      const flb = this.getClient();
      const places: any = await flb.places.query({ limit: 100, ...query });
      const list = Array.isArray(places) ? places : [];

      return list.map((p: any) => this.normalizePlace(p));
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to list places:', err);
      return [];
    }
  }

  /**
   * Retrieves active Fleetbase customers (active customer contacts + active vendors)
   */
  async getActiveCustomers(
    query: { query?: string; limit?: number } = {}
  ): Promise<FleetbaseCustomerDTO[]> {
    try {
      const adapter = this.getClient().getAdapter();
      const requestQuery = {
        limit: query.limit ?? 100,
        ...(query.query ? { query: query.query } : {}),
      };

      const [contactsRes, vendorsRes] = await Promise.allSettled([
        adapter.get('contacts', { type: 'customer', ...requestQuery }),
        adapter.get('vendors', { status: 'active', ...requestQuery }),
      ]);

      const customersById = new Map<string, FleetbaseCustomerDTO>();

      const unwrapAttrs = (item: any) =>
        item?.attributes && typeof item.attributes === 'object'
          ? { ...item.attributes, id: item.id || item.attributes.id }
          : item;

      if (contactsRes.status === 'fulfilled' && Array.isArray(contactsRes.value)) {
        for (const raw of contactsRes.value) {
          const attrs = unwrapAttrs(raw);
          if (!attrs?.id || !isActiveFleetbaseCustomerRecord(attrs, 'contact')) {
            continue;
          }

          const primaryPlace = attrs.place && attrs.place.id ? this.normalizePlace(attrs.place) : null;
          const placeMap = new Map<string, FleetbasePlaceDTO>();
          if (primaryPlace) {
            placeMap.set(primaryPlace.id, primaryPlace);
          }
          if (Array.isArray(attrs.places)) {
            for (const p of attrs.places) {
              const normalized = this.normalizePlace(p);
              if (normalized.id && !placeMap.has(normalized.id)) {
                placeMap.set(normalized.id, normalized);
              }
            }
          }

          customersById.set(attrs.id, {
            id: attrs.id,
            customer_id: attrs.customer_id || null,
            kind: 'contact',
            name: attrs.name || attrs.title || attrs.email || attrs.id,
            title: attrs.title || null,
            business_name: attrs.meta?.business_name || null,
            email: attrs.email || null,
            phone: attrs.phone || null,
            status: String(attrs.status || attrs.meta?.status || 'active').toLowerCase(),
            type: attrs.type || 'customer',
            place: primaryPlace,
            places: Array.from(placeMap.values()),
          });
        }
      }

      if (vendorsRes.status === 'fulfilled' && Array.isArray(vendorsRes.value)) {
        for (const raw of vendorsRes.value) {
          const attrs = unwrapAttrs(raw);
          if (!attrs?.id || !isActiveFleetbaseCustomerRecord(attrs, 'vendor')) {
            continue;
          }
          if (customersById.has(attrs.id)) {
            continue;
          }

          const primaryPlace = attrs.place && attrs.place.id ? this.normalizePlace(attrs.place) : null;
          const placeMap = new Map<string, FleetbasePlaceDTO>();
          if (primaryPlace) {
            placeMap.set(primaryPlace.id, primaryPlace);
          }
          if (Array.isArray(attrs.places)) {
            for (const p of attrs.places) {
              const normalized = this.normalizePlace(p);
              if (normalized.id && !placeMap.has(normalized.id)) {
                placeMap.set(normalized.id, normalized);
              }
            }
          }

          customersById.set(attrs.id, {
            id: attrs.id,
            customer_id: null,
            kind: 'vendor',
            name: attrs.name || attrs.email || attrs.id,
            title: attrs.type || null,
            business_name: attrs.name || null,
            email: attrs.email || null,
            phone: attrs.phone || null,
            status: String(attrs.status || 'active').toLowerCase(),
            type: attrs.type || 'vendor',
            place: primaryPlace,
            places: Array.from(placeMap.values()),
          });
        }
      }

      return Array.from(customersById.values()).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      );
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to list active customers:', err);
      return [];
    }
  }

  /**
   * Retrieves Fleetbase service rates filtered by service type and/or order config
   */
  async getServiceRates(
    params: {
      serviceType?: string;
      orderConfigId?: string;
      serviceArea?: string;
      zone?: string;
    } = {}
  ): Promise<FleetbaseServiceRateDTO[]> {
    try {
      const adapter = this.getClient().getAdapter();
      const queryParams: Record<string, any> = { limit: 100 };
      if (params.serviceType) {
        queryParams.service_type = params.serviceType;
      }
      if (params.serviceArea) {
        queryParams.service_area = params.serviceArea;
      }
      if (params.zone) {
        queryParams.zone = params.zone;
      }

      const rawRates: any = await adapter.get('service-rates', queryParams);
      const list = Array.isArray(rawRates) ? rawRates : [];

      const requestedType = params.serviceType?.trim().toLowerCase();
      const requestedConfig = params.orderConfigId?.trim();

      const mapped: FleetbaseServiceRateDTO[] = [];
      for (const item of list) {
        const attrs =
          item?.attributes && typeof item.attributes === 'object'
            ? { ...item.attributes, id: item.id || item.attributes.id }
            : item;

        if (!attrs?.id) continue;

        const rateConfig =
          typeof attrs.order_config === 'string'
            ? attrs.order_config
            : attrs.order_config?.id || null;
        const rateType = String(attrs.service_type || '').trim();

        // Defensive client-side filter because Fleetbase API ignores ?order_config
        if (requestedType || requestedConfig) {
          const matchesType = Boolean(
            requestedType && rateType.toLowerCase() === requestedType
          );
          const matchesConfig = Boolean(
            requestedConfig && rateConfig && rateConfig === requestedConfig
          );
          if (!matchesType && !matchesConfig) {
            continue;
          }
        }

        const currency = String(attrs.currency || 'EGP').toUpperCase();
        const baseFeeMinor = Number(attrs.base_fee ?? 0) || 0;

        mapped.push({
          id: attrs.id,
          order_config: rateConfig,
          service_name: attrs.service_name || attrs.name || attrs.id,
          service_type: rateType || params.serviceType || 'transport',
          base_fee: baseFeeMinor,
          base_fee_major: fleetbaseMinorToMajor(baseFeeMinor, currency),
          currency,
          rate_calculation_method: attrs.rate_calculation_method || null,
          duration_terms: attrs.duration_terms || null,
          estimated_days:
            attrs.estimated_days !== undefined && attrs.estimated_days !== null
              ? Number(attrs.estimated_days)
              : null,
          max_distance:
            attrs.max_distance !== undefined && attrs.max_distance !== null
              ? Number(attrs.max_distance)
              : null,
          max_distance_unit: attrs.max_distance_unit || null,
          service_area:
            typeof attrs.service_area === 'string'
              ? attrs.service_area
              : attrs.service_area?.name || attrs.service_area?.id || null,
          zone:
            typeof attrs.zone === 'string'
              ? attrs.zone
              : attrs.zone?.name || attrs.zone?.id || null,
        });
      }

      return mapped;
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to list service rates:', err);
      return [];
    }
  }

  /**
   * Queries Fleetbase preliminary service quotes for a pickup/dropoff pair
   */
  async getServiceQuotes(params: {
    pickup: string;
    dropoff: string;
    serviceType?: string;
    currency?: string;
  }): Promise<FleetbaseServiceQuoteDTO[]> {
    if (!params.pickup || !params.dropoff) {
      return [];
    }
    try {
      const adapter = this.getClient().getAdapter();
      const queryParams: Record<string, any> = {
        pickup: params.pickup,
        dropoff: params.dropoff,
        all: true,
      };
      if (params.serviceType) {
        queryParams.service_type = params.serviceType;
      }
      if (params.currency) {
        queryParams.currency = params.currency;
      }

      const rawQuotes: any = await adapter.get('service-quotes', queryParams);
      const list = Array.isArray(rawQuotes)
        ? rawQuotes
        : rawQuotes && typeof rawQuotes === 'object' && rawQuotes.id
          ? [rawQuotes]
          : [];

      return list
        .map((item: any) => {
          const attrs =
            item?.attributes && typeof item.attributes === 'object'
              ? { ...item.attributes, id: item.id || item.attributes.id }
              : item;
          if (!attrs?.id) return null;

          const currency = String(attrs.currency || 'EGP').toUpperCase();
          const amountMinor = Number(attrs.amount ?? 0) || 0;
          const items = Array.isArray(attrs.items)
            ? attrs.items.map((it: any) => {
                const itemCurr = String(it.currency || currency).toUpperCase();
                const itemMinor = Number(it.amount ?? 0) || 0;
                return {
                  amount: itemMinor,
                  amount_major: fleetbaseMinorToMajor(itemMinor, itemCurr),
                  currency: itemCurr,
                  details: it.details || null,
                  code: it.code || null,
                };
              })
            : [];

          return {
            id: attrs.id,
            service_rate:
              typeof attrs.service_rate === 'string'
                ? attrs.service_rate
                : attrs.service_rate?.id || null,
            service_rate_name: attrs.service_rate_name || null,
            service_name: attrs.service_name || null,
            amount: amountMinor,
            amount_major: fleetbaseMinorToMajor(amountMinor, currency),
            currency,
            request_id: attrs.request_id || null,
            items,
          } as FleetbaseServiceQuoteDTO;
        })
        .filter((q): q is FleetbaseServiceQuoteDTO => Boolean(q));
    } catch (err: any) {
      console.warn('[FleetbaseClientService] Failed to fetch service quotes:', err?.message || err);
      return [];
    }
  }

  /**
   * Creates a new place in Fleetbase
   */
  async createPlace(attributes: Record<string, any>): Promise<FleetbasePlaceDTO> {
    const flb = this.getClient();
    const created: any = await flb.places.create(attributes);
    const attrs = created.attributes || created;

    return {
      id: created.id || attrs.id,
      name: attrs.name || null,
      address: attrs.address || attrs.street1 || '',
      street1: attrs.street1 || null,
      street2: attrs.street2 || null,
      city: attrs.city || null,
      province: attrs.province || null,
      postal_code: attrs.postal_code || null,
      country: attrs.country || null,
      phone: attrs.phone || null,
      avatar_url: attrs.avatar_url || null,
      location: attrs.location || null,
      type: attrs.type || 'place',
      created_at: attrs.created_at || null,
      updated_at: attrs.updated_at || null,
    };
  }

  /**
   * Creates an order in Fleetbase
   */
  async createOrder(payloadData: Record<string, any>): Promise<any> {
    const flb = this.getClient();
    return await flb.orders.create(payloadData);
  }

  /**
   * Retrieves single order by ID (unwraps attributes consistently)
   */
  async getOrder(orderId: string): Promise<Record<string, any> | null> {
    const flb = this.getClient();
    const record: any = await flb.orders.findRecord(orderId);
    if (!record) return null;
    const attrs = record.attributes && typeof record.attributes === 'object' ? record.attributes : record;
    return {
      ...attrs,
      id: record.id || attrs.id || orderId,
    };
  }

  /**
   * Dispatches an order in Fleetbase
   */
  async dispatchOrder(orderId: string): Promise<any> {
    const flb = this.getClient();
    return await flb.getAdapter().post(`orders/${orderId}/dispatch`);
  }

  /**
   * Lists raw unwrapped order objects from Fleetbase (preserving meta, tracking_number, tracking_statuses, driver_assigned)
   */
  async listRawOrders(query: Record<string, any> = {}): Promise<Record<string, any>[]> {
    try {
      const flb = this.getClient();
      const orders: any = await flb.orders.query({ limit: 100, ...query });
      const list = Array.isArray(orders) ? orders : [];

      return list.map((ord: any) => {
        const attrs = ord.attributes && typeof ord.attributes === 'object' ? ord.attributes : ord;
        return {
          ...attrs,
          id: ord.id || attrs.id,
        };
      });
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to list raw orders:', err);
      return [];
    }
  }

  /**
   * Lists orders from Fleetbase
   */
  async listOrders(query: Record<string, any> = {}): Promise<FleetbaseOrderSummaryDTO[]> {
    const list = await this.listRawOrders({ limit: 50, ...query });

    return list.map((attrs: any) => {
      const payload = attrs.payload || {};
      const pickup = payload.pickup || {};
      const dropoff = payload.dropoff || {};
      const driver = attrs.driver_assigned || {};
      const trackingNumber = extractFleetbaseTrackingCode(attrs);
      const trackingStatus = extractFleetbaseTrackingStatusLabel(attrs);

      return {
        id: attrs.id,
        internal_id: attrs.internal_id || null,
        order_config:
          typeof attrs.order_config === 'string'
            ? attrs.order_config
            : attrs.order_config?.name || null,
        type: attrs.type || 'transport',
        status: attrs.status || 'created',
        tracking_number: trackingNumber,
        tracking_status: trackingStatus,
        pickup_name: pickup.name || pickup.address || 'Origin Hub',
        dropoff_name: dropoff.name || dropoff.address || 'Destination',
        driver_name: driver.name || null,
        driver_phone: driver.phone || null,
        created_at: attrs.created_at || null,
        updated_at: attrs.updated_at || null,
      };
    });
  }
}

export const fleetbaseClientService = new FleetbaseClientService();

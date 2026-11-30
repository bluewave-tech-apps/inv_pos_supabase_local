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
} from '../schemas/fleetbase-integration.schema';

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
   * Retrieves places / internal addresses from Fleetbase
   */
  async getPlaces(query: Record<string, any> = {}): Promise<FleetbasePlaceDTO[]> {
    try {
      const flb = this.getClient();
      const places: any = await flb.places.query({ limit: 100, ...query });
      const list = Array.isArray(places) ? places : [];

      return list.map((p: any) => {
        const attrs = p.attributes || p;
        return {
          id: p.id || attrs.id,
          name: attrs.name || null,
          address: attrs.address || attrs.street1 || 'No address line',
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
      });
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to list places:', err);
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
   * Retrieves single order by ID
   */
  async getOrder(orderId: string): Promise<any> {
    const flb = this.getClient();
    return await flb.orders.findRecord(orderId);
  }

  /**
   * Dispatches an order in Fleetbase
   */
  async dispatchOrder(orderId: string): Promise<any> {
    const flb = this.getClient();
    return await flb.getAdapter().post(`orders/${orderId}/dispatch`);
  }

  /**
   * Lists orders from Fleetbase
   */
  async listOrders(query: Record<string, any> = {}): Promise<FleetbaseOrderSummaryDTO[]> {
    try {
      const flb = this.getClient();
      const orders: any = await flb.orders.query({ limit: 50, ...query });
      const list = Array.isArray(orders) ? orders : [];

      return list.map((ord: any) => {
        const attrs = ord.attributes || ord;
        const payload = attrs.payload || {};
        const pickup = payload.pickup || {};
        const dropoff = payload.dropoff || {};
        const driver = attrs.driver_assigned || {};
        const rawTracking = attrs.tracking_number;
        const trackingNumber =
          typeof rawTracking === 'string'
            ? rawTracking
            : rawTracking?.tracking_number || null;
        const trackingStatus =
          typeof rawTracking === 'object' && rawTracking !== null
            ? rawTracking.status || null
            : null;

        return {
          id: ord.id || attrs.id,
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
    } catch (err: any) {
      console.error('[FleetbaseClientService] Failed to list orders:', err);
      return [];
    }
  }
}

export const fleetbaseClientService = new FleetbaseClientService();

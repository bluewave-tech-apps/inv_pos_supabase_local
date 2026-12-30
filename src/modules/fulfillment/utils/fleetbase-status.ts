/**
 * Fleetbase Status Normalization, Tracking & Geo Extraction Utilities
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/utils/fleetbase-status
 */

import type { ShipmentStatus } from '../types/fulfillment.types';
import { buildFleetbaseTrackingUrl } from './fleetbase-urls';

export interface FleetbaseTrackingStatusItem {
  id: string;
  status: string;
  code: string | null;
  details: string | null;
  createdAt: string | null;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export type FleetbaseOrderLike = Record<string, any>;

function unwrapOrderAttrs(orderOrData: any): Record<string, any> {
  if (!orderOrData || typeof orderOrData !== 'object') {
    return {};
  }
  return orderOrData.attributes && typeof orderOrData.attributes === 'object'
    ? { ...orderOrData.attributes, id: orderOrData.id || orderOrData.attributes.id }
    : orderOrData;
}

/**
 * Extracts the tracking code string from either a raw string or Fleetbase's nested
 * tracking_number object ({ tracking_number, code, status, status_code, url }).
 */
export function extractFleetbaseTrackingCode(orderOrData: any): string | null {
  const attrs = unwrapOrderAttrs(orderOrData);
  const raw = attrs.tracking_number;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (raw && typeof raw === 'object') {
    const candidate =
      typeof raw.tracking_number === 'string'
        ? raw.tracking_number
        : typeof raw.code === 'string'
          ? raw.code
          : null;
    if (candidate) {
      const trimmed = candidate.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
  }

  return null;
}

/**
 * Resolves the public Fleetbase tracking URL for an order, preferring the order's
 * tracking_number.url field and falling back to buildFleetbaseTrackingUrl.
 */
export function extractFleetbaseTrackingUrl(
  orderOrData: any,
  configuredConsoleUrl?: string | null
): string | null {
  const attrs = unwrapOrderAttrs(orderOrData);
  const raw = attrs.tracking_number;

  if (raw && typeof raw === 'object' && typeof raw.url === 'string') {
    const trimmedUrl = raw.url.trim();
    if (trimmedUrl.length > 0) {
      return trimmedUrl;
    }
  }

  const code = extractFleetbaseTrackingCode(attrs);
  return buildFleetbaseTrackingUrl(code, configuredConsoleUrl);
}

/**
 * Extracts human-readable tracking status label from an order or tracking_number object.
 */
export function extractFleetbaseTrackingStatusLabel(orderOrData: any): string | null {
  const attrs = unwrapOrderAttrs(orderOrData);
  const raw = attrs.tracking_number;

  if (raw && typeof raw === 'object' && typeof raw.status === 'string' && raw.status.trim()) {
    return raw.status.trim();
  }
  if (typeof attrs.status === 'string' && attrs.status.trim()) {
    return attrs.status.trim();
  }
  return null;
}

/**
 * Extracts machine-readable tracking status code from an order or tracking_number object.
 */
export function extractFleetbaseTrackingStatusCode(orderOrData: any): string | null {
  const attrs = unwrapOrderAttrs(orderOrData);
  const raw = attrs.tracking_number;

  if (
    raw &&
    typeof raw === 'object' &&
    typeof raw.status_code === 'string' &&
    raw.status_code.trim()
  ) {
    return raw.status_code.trim();
  }
  if (typeof attrs.status === 'string' && attrs.status.trim()) {
    return attrs.status.trim();
  }
  return null;
}

/**
 * Parses GeoJSON Point ({ type: 'Point', coordinates: [lng, lat] }) or { latitude, longitude }
 * into { latitude, longitude }. Returns null if invalid, NaN, or [0, 0].
 */
export function extractGeoPoint(location: any): GeoPoint | null {
  if (!location || typeof location !== 'object') {
    return null;
  }

  let lat: number | null = null;
  let lng: number | null = null;

  if (Array.isArray(location.coordinates) && location.coordinates.length >= 2) {
    const rawLng = Number(location.coordinates[0]);
    const rawLat = Number(location.coordinates[1]);
    if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
      lng = rawLng;
      lat = rawLat;
    }
  } else if (typeof location.coordinates === 'string') {
    const parts = location.coordinates.trim().split(/[\s,]+/);
    if (parts.length >= 2) {
      const rawLng = Number(parts[0]);
      const rawLat = Number(parts[1]);
      if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
        lng = rawLng;
        lat = rawLat;
      }
    }
  } else if (location.latitude !== undefined && location.longitude !== undefined) {
    const rawLat = Number(location.latitude);
    const rawLng = Number(location.longitude);
    if (Number.isFinite(rawLat) && Number.isFinite(rawLng)) {
      lat = rawLat;
      lng = rawLng;
    }
  }

  if (lat === null || lng === null) {
    return null;
  }

  if (lat === 0 && lng === 0) {
    return null;
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }

  return { latitude: lat, longitude: lng };
}

/**
 * Extracts and chronologically sorts Fleetbase tracking_statuses entries.
 */
export function extractFleetbaseTrackingTimeline(orderOrData: any): FleetbaseTrackingStatusItem[] {
  const attrs = unwrapOrderAttrs(orderOrData);
  const rawList = attrs.tracking_statuses;
  if (!Array.isArray(rawList)) {
    return [];
  }

  const mapped: FleetbaseTrackingStatusItem[] = rawList
    .filter((item) => item && typeof item === 'object')
    .map((item: any, idx: number) => ({
      id: String(item.id || `status_${idx}`),
      status: String(item.status || item.code || 'Update'),
      code: typeof item.code === 'string' && item.code.trim() ? item.code.trim() : null,
      details: typeof item.details === 'string' && item.details.trim() ? item.details.trim() : null,
      createdAt: typeof item.created_at === 'string' ? item.created_at : null,
    }));

  return mapped.sort((a, b) => {
    const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
    return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
  });
}

function normalizeStatusToken(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().toLowerCase().replace(/^order\./, '').replace(/[\s-]+/g, '_');
}

const POST_DISPATCH_NO_CANCEL: ReadonlySet<ShipmentStatus> = new Set([
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERED',
  'AWAITING_REVIEW',
  'RETURNED',
]);

const TERMINAL_OR_REVIEW: ReadonlySet<ShipmentStatus> = new Set([
  'DELIVERED',
  'AWAITING_REVIEW',
  'RETURNED',
  'CANCELLED',
]);

/**
 * Maps Fleetbase order status, tracking_number status_code, or webhook event name
 * into internal ShipmentStatus while enforcing monotonic and post-dispatch safety guards.
 * Returns null if no status transition should occur.
 */
export function mapFleetbaseStatusToShipmentStatus(params: {
  fleetbaseStatus?: string | null;
  trackingStatusCode?: string | null;
  webhookEvent?: string | null;
  currentStatus: ShipmentStatus;
  requireDeliveryReview?: boolean;
}): ShipmentStatus | null {
  const { currentStatus, requireDeliveryReview = false } = params;

  const candidates = [
    normalizeStatusToken(params.webhookEvent),
    normalizeStatusToken(params.fleetbaseStatus),
    normalizeStatusToken(params.trackingStatusCode),
  ].filter(Boolean);

  let mapped: ShipmentStatus | null = null;

  for (const token of candidates) {
    if (token === 'completed' || token === 'delivered') {
      if (currentStatus === 'DELIVERED') {
        return null;
      }
      const target: ShipmentStatus = requireDeliveryReview ? 'AWAITING_REVIEW' : 'DELIVERED';
      if (target === currentStatus) {
        return null;
      }
      mapped = target;
      break;
    }

    if (token === 'failed' || token === 'delivery_failed' || token === 'undelivered') {
      if (currentStatus === 'DELIVERED') {
        return null;
      }
      mapped = 'DELIVERY_FAILED';
      break;
    }

    if (token === 'returned') {
      mapped = 'RETURNED';
      break;
    }

    if (token === 'canceled' || token === 'cancelled') {
      if (POST_DISPATCH_NO_CANCEL.has(currentStatus)) {
        return null;
      }
      mapped = 'CANCELLED';
      break;
    }

    if (
      token === 'started' ||
      token === 'enroute' ||
      token === 'driver_enroute' ||
      token === 'in_transit' ||
      token === 'arrived' ||
      token === 'out_for_delivery' ||
      token === 'picking_up' ||
      token === 'picked_up'
    ) {
      if (TERMINAL_OR_REVIEW.has(currentStatus)) {
        return null;
      }
      mapped = 'IN_TRANSIT';
      break;
    }

    if (token === 'dispatched' || token === 'assigned' || token === 'driver_assigned') {
      if (currentStatus === 'IN_TRANSIT' || TERMINAL_OR_REVIEW.has(currentStatus)) {
        return null;
      }
      mapped = 'DISPATCHED';
      break;
    }

    if (token === 'created' || token === 'preparing' || token === 'pending') {
      if (currentStatus === 'DRAFT' || currentStatus === 'READY_FOR_DISPATCH') {
        mapped = 'PENDING_PROVIDER';
      }
      break;
    }
  }

  if (!mapped || mapped === currentStatus) {
    return null;
  }

  return mapped;
}

/**
 * Fulfillment Operational Notifications & Data Privacy Masking Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T080
 * @module modules/fulfillment/services/fulfillment-notifications.service
 */

import { prisma } from '@/lib/db/prisma';

export interface MaskedAddressResult {
  recipientName: string;
  recipientPhone: string;
  country: string;
  city: string;
  street: string;
  isMasked: boolean;
}

export class FulfillmentNotificationsService {
  /**
   * Dispatches real-time notification on picking shortage
   */
  async notifyPickingShortage(params: {
    companyId: bigint;
    branchId: bigint;
    fulfillmentId: bigint;
    fulfillmentNumber: string;
    itemCode: string;
    shortageQty: string;
  }) {
    return await prisma.appNotification.create({
      data: {
        companyId: params.companyId,
        branchId: params.branchId,
        targetPermissionKey: 'fulfillment_delivery.exceptions.manage',
        eventType: 'fulfillment.picking.shortage',
        entityType: 'Fulfillment',
        entityId: params.fulfillmentId.toString(),
        titleEn: `Picking Shortage: ${params.fulfillmentNumber}`,
        titleAr: `نقص في الانتقاء: ${params.fulfillmentNumber}`,
        bodyEn: `Shortage of ${params.shortageQty} units observed for item #${params.itemCode}`,
        bodyAr: `تم تسجيل نقص بقيمة ${params.shortageQty} وحدة للصنف #${params.itemCode}`,
        actionUrl: `/fulfillment/exceptions`,
      },
    });
  }

  /**
   * Dispatches notification on quality inspection failure
   */
  async notifyQualityFailure(params: {
    companyId: bigint;
    branchId: bigint;
    fulfillmentId: bigint;
    fulfillmentNumber: string;
    rejectedItemsCount: number;
  }) {
    return await prisma.appNotification.create({
      data: {
        companyId: params.companyId,
        branchId: params.branchId,
        targetPermissionKey: 'fulfillment_delivery.quality.manage',
        eventType: 'fulfillment.quality.rejected',
        entityType: 'Fulfillment',
        entityId: params.fulfillmentId.toString(),
        titleEn: `Quality Inspection Failed: ${params.fulfillmentNumber}`,
        titleAr: `فشل فحص الجودة: ${params.fulfillmentNumber}`,
        bodyEn: `${params.rejectedItemsCount} items rejected during quality inspection.`,
        bodyAr: `تم رفض ${params.rejectedItemsCount} صنف أثناء فحص الجودة.`,
        actionUrl: `/fulfillment/quality`,
      },
    });
  }

  /**
   * Dispatches notification when order is ready for customer pickup
   */
  async notifyPickupReady(params: {
    companyId: bigint;
    branchId: bigint;
    shipmentId: bigint;
    shipmentNumber: string;
    customerName: string;
    verificationCode: string;
  }) {
    return await prisma.appNotification.create({
      data: {
        companyId: params.companyId,
        branchId: params.branchId,
        targetPermissionKey: 'fulfillment_delivery.pickup.view',
        eventType: 'fulfillment.pickup.ready',
        entityType: 'Shipment',
        entityId: params.shipmentId.toString(),
        titleEn: `Ready for Pickup: ${params.shipmentNumber}`,
        titleAr: `جاهز للاستلام: ${params.shipmentNumber}`,
        bodyEn: `Customer ${params.customerName} can collect with code ${params.verificationCode}`,
        bodyAr: `العميل ${params.customerName} يمكنه الاستلام بالكود ${params.verificationCode}`,
        actionUrl: `/fulfillment/pickup`,
      },
    });
  }

  /**
   * Dispatches notification on delivery failure
   */
  async notifyDeliveryFailure(params: {
    companyId: bigint;
    branchId: bigint;
    shipmentId: bigint;
    shipmentNumber: string;
    failureReason: string;
  }) {
    return await prisma.appNotification.create({
      data: {
        companyId: params.companyId,
        branchId: params.branchId,
        targetPermissionKey: 'fulfillment_delivery.exceptions.manage',
        eventType: 'fulfillment.delivery.failed',
        entityType: 'Shipment',
        entityId: params.shipmentId.toString(),
        titleEn: `Delivery Failed: ${params.shipmentNumber}`,
        titleAr: `فشل التسليم: ${params.shipmentNumber}`,
        bodyEn: `Delivery attempt failed: ${params.failureReason}`,
        bodyAr: `فشلت محاولة التوصيل: ${params.failureReason}`,
        actionUrl: `/fulfillment/exceptions`,
      },
    });
  }

  /**
   * Masks sensitive customer street/building details for unauthorized staff (e.g. general pickers)
   */
  maskAddressForStaff(
    address: {
      recipientName: string;
      recipientPhone: string;
      country: string;
      city: string;
      street: string;
    },
    userPermissions: string[]
  ): MaskedAddressResult {
    const isAuthorized =
      userPermissions.includes('fulfillment_delivery.shipments.view') ||
      userPermissions.includes('fulfillment_delivery.shipments.manage');

    if (isAuthorized) {
      return {
        recipientName: address.recipientName,
        recipientPhone: address.recipientPhone,
        country: address.country,
        city: address.city,
        street: address.street,
        isMasked: false,
      };
    }

    // Mask street & contact phone for unauthorized staff
    return {
      recipientName: address.recipientName.slice(0, 3) + '***',
      recipientPhone: '***-***-****',
      country: address.country,
      city: address.city,
      street: '*** Protected Customer Address ***',
      isMasked: true,
    };
  }
}

export const fulfillmentNotificationsService = new FulfillmentNotificationsService();

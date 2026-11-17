/**
 * Transactional Non-Cyclic Customer Merge Service
 * Feature: 018-customer-management (T058)
 */

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/db/prisma';
import {
  MergeCustomersInputSchema,
  type MergeCustomersInput,
} from '../schemas/customer.schema';
import type { CustomerMergeResultDto } from '../types/customer.types';
import { customerAuditService } from './customer-audit.service';
import { CustomerDomainError } from './customer.service';

export class CustomerMergeService {
  /**
   * Merges `sourceCustomerId` into `masterCustomerId` inside a single ACID transaction:
   * - Rejects self-merge, Walk-in Customer merge, already-merged source/master, and cyclic merges
   * - Preserves and re-links all transactions, invoices, payments, returns, refunds, credits,
   *   notes, documents, tags, contacts, and non-duplicate addresses
   * - Marks source customer `MERGED` (`isActive = false`, `mergedIntoCustomerId = master`)
   * - Writes immutable `customer_merge_history`, `customer_audit_logs`, `security_audit_logs`,
   *   and `customer.merged` outbox event.
   */
  async mergeCustomers(
    companyId: string | bigint,
    rawInput: MergeCustomersInput,
    actorEmployeeId: string | bigint
  ): Promise<CustomerMergeResultDto> {
    const input = MergeCustomersInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const sourceId = BigInt(input.sourceCustomerId);
    const masterId = BigInt(input.masterCustomerId);
    const empId = BigInt(String(actorEmployeeId));

    if (sourceId === masterId) {
      throw new CustomerDomainError('Cannot merge a customer into itself.', 'INVALID_STATE', 400);
    }

    return prisma.$transaction(async (tx) => {
      // Lock both customer rows in deterministic ID order to avoid deadlocks
      const [firstId, secondId] =
        sourceId < masterId ? [sourceId, masterId] : [masterId, sourceId];
      await tx.$queryRaw`
        SELECT id FROM public.customers
        WHERE company_id = ${cid} AND id IN (${firstId}, ${secondId})
        ORDER BY id ASC
        FOR UPDATE
      `;

      const [source, master] = await Promise.all([
        tx.customer.findFirst({
          where: { id: sourceId, companyId: cid },
          include: { individualDetails: true, businessDetails: true },
        }),
        tx.customer.findFirst({
          where: { id: masterId, companyId: cid },
          include: { individualDetails: true, businessDetails: true },
        }),
      ]);

      if (!source) {
        throw new CustomerDomainError('Source customer not found.', 'NOT_FOUND', 404);
      }
      if (!master) {
        throw new CustomerDomainError('Master customer not found.', 'NOT_FOUND', 404);
      }
      if (source.isWalkin) {
        throw new CustomerDomainError(
          'Permanent Walk-in Customer cannot be merged as a source customer.',
          'WALKIN_PROTECTED',
          400
        );
      }
      if (source.status === 'MERGED') {
        throw new CustomerDomainError(
          `Source customer ${source.customerCode} is already MERGED.`,
          'INVALID_STATE',
          400
        );
      }
      if (master.status === 'MERGED') {
        throw new CustomerDomainError(
          `Target master customer ${master.customerCode} is MERGED and cannot receive merges.`,
          'INVALID_STATE',
          400
        );
      }

      // Cycle detection: ensure master does not walk back to source via mergedIntoCustomerId
      let cursorId: bigint | null = master.mergedIntoCustomerId;
      const visited = new Set<bigint>([master.id]);
      while (cursorId !== null) {
        if (cursorId === source.id || visited.has(cursorId)) {
          throw new CustomerDomainError(
            'Cyclic customer merge chain detected; operation aborted.',
            'INVALID_STATE',
            400
          );
        }
        visited.add(cursorId);
        const parent = await tx.customer.findUnique({
          where: { id: cursorId },
          select: { mergedIntoCustomerId: true },
        });
        cursorId = parent?.mergedIntoCustomerId ?? null;
      }

      const relinkedCounts: Record<string, number> = {};

      // Re-link operational and commercial history tables sequentially inside tx
      const soRes = await tx.salesOrder.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const invRes = await tx.salesInvoice.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const retRes = await tx.salesReturn.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const payRes = await tx.paymentTransaction.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const refRes = await tx.refundRequest.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const credRes = await tx.customerCredit.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const holdRes = await tx.customerCreditHold.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const contRes = await tx.customerContact.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId, isPrimary: false },
      });
      const noteRes = await tx.customerNote.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const docRes = await tx.customerDocument.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const cartRes = await tx.posSuspendedCart.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const cpAssignRes = await tx.couponAssignment.updateMany({
        where: { customerId: sourceId },
        data: { customerId: masterId },
      });
      const cpResvRes = await tx.couponReservation.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const cpRedempRes = await tx.couponRedemption.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const promoAppRes = await tx.promotionApplication.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      const promoUseRes = await tx.promotionUsage.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });

      relinkedCounts.salesOrders = soRes.count;
      relinkedCounts.salesInvoices = invRes.count;
      relinkedCounts.salesReturns = retRes.count;
      relinkedCounts.paymentTransactions = payRes.count;
      relinkedCounts.refundRequests = refRes.count;
      relinkedCounts.customerCredits = credRes.count;
      relinkedCounts.customerCreditHolds = holdRes.count;
      relinkedCounts.customerContacts = contRes.count;
      relinkedCounts.customerNotes = noteRes.count;
      relinkedCounts.customerDocuments = docRes.count;
      relinkedCounts.posSuspendedCarts = cartRes.count;
      relinkedCounts.couponAssignments = cpAssignRes.count;
      relinkedCounts.couponReservations = cpResvRes.count;
      relinkedCounts.couponRedemptions = cpRedempRes.count;
      relinkedCounts.promotionApplications = promoAppRes.count;
      relinkedCounts.promotionUsages = promoUseRes.count;

      // Re-link addresses safely avoiding partial unique default & (customer_id, address_id) conflicts
      const masterAddressIds = new Set(
        (
          await tx.customerAddress.findMany({
            where: { customerId: masterId },
            select: { addressId: true },
          })
        ).map((a) => a.addressId)
      );
      const sourceAddresses = await tx.customerAddress.findMany({
        where: { companyId: cid, customerId: sourceId },
      });
      let movedAddresses = 0;
      for (const sa of sourceAddresses) {
        if (masterAddressIds.has(sa.addressId)) {
          await tx.customerAddress.update({
            where: { id: sa.id },
            data: {
              isActive: false,
              isDefaultBilling: false,
              isDefaultShipping: false,
              deletedAt: new Date(),
            },
          });
        } else {
          await tx.customerAddress.update({
            where: { id: sa.id },
            data: {
              customerId: masterId,
              isDefaultBilling: false,
              isDefaultShipping: false,
            },
          });
          movedAddresses++;
        }
      }
      relinkedCounts.customerAddresses = movedAddresses;

      // Re-link tags safely
      const sourceTags = await tx.customerTagAssignment.findMany({
        where: { customerId: sourceId },
      });
      if (sourceTags.length > 0) {
        await tx.customerTagAssignment.createMany({
          data: sourceTags.map((st) => ({
            customerId: masterId,
            tagId: st.tagId,
            assignedByEmployeeId: empId,
          })),
          skipDuplicates: true,
        });
        await tx.customerTagAssignment.deleteMany({ where: { customerId: sourceId } });
      }
      relinkedCounts.customerTags = sourceTags.length;

      // Re-link external references
      const extRes = await tx.customerExternalReference.updateMany({
        where: { companyId: cid, customerId: sourceId },
        data: { customerId: masterId },
      });
      relinkedCounts.externalReferences = extRes.count;

      // Mark source customer MERGED
      await tx.customer.update({
        where: { id: sourceId },
        data: {
          status: 'MERGED',
          isActive: false,
          mergedIntoCustomerId: masterId,
          deletedAt: new Date(),
          updatedByEmployeeId: empId,
        },
      });

      const snapshot = {
        sourceCustomerCode: source.customerCode,
        sourceDisplayName: source.name,
        sourceType: source.customerType,
        sourceGroupId: source.customerGroupId?.toString() ?? null,
        masterCustomerCode: master.customerCode,
        relinkedCounts,
      };

      const mergeHistory = await tx.customerMergeHistory.create({
        data: {
          companyId: cid,
          sourceCustomerId: sourceId,
          masterCustomerId: masterId,
          mergedByEmployeeId: empId,
          reason: input.reason,
          snapshot: snapshot as Prisma.InputJsonValue,
        },
      });

      await customerAuditService.recordInTx(tx, {
        companyId: cid,
        customerId: masterId,
        entityType: 'CustomerMergeHistory',
        entityId: mergeHistory.id,
        action: 'MERGED',
        actorEmployeeId: empId,
        newValues: snapshot,
        reason: input.reason,
        recordSecurityAudit: true,
        domainEvent: {
          eventType: 'customer.merged',
          aggregateType: 'Customer',
          aggregateId: masterId.toString(),
          payload: {
            companyId: cid.toString(),
            sourceCustomerId: sourceId.toString(),
            masterCustomerId: masterId.toString(),
            mergeHistoryId: mergeHistory.id.toString(),
            actorEmployeeId: empId.toString(),
            reason: input.reason,
          },
        },
      });

      return {
        mergeHistoryId: mergeHistory.id.toString(),
        sourceCustomerId: sourceId.toString(),
        masterCustomerId: masterId.toString(),
        mergedAt: mergeHistory.mergedAt.toISOString(),
        relinkedCounts,
      };
    });
  }

  async listMergeHistory(companyId: string | bigint) {
    const cid = BigInt(String(companyId));
    const rows = await prisma.customerMergeHistory.findMany({
      where: { companyId: cid },
      include: {
        sourceCustomer: { select: { id: true, customerCode: true, name: true } },
        masterCustomer: { select: { id: true, customerCode: true, name: true } },
        mergedByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { mergedAt: 'desc' },
      take: 50,
    });

    return rows.map((r) => ({
      id: r.id.toString(),
      sourceCustomerId: r.sourceCustomerId.toString(),
      sourceCustomerCode: r.sourceCustomer.customerCode,
      sourceCustomerName: r.sourceCustomer.name,
      masterCustomerId: r.masterCustomerId.toString(),
      masterCustomerCode: r.masterCustomer.customerCode,
      masterCustomerName: r.masterCustomer.name,
      mergedByName: `${r.mergedByEmployee.firstName} ${r.mergedByEmployee.lastName}`.trim(),
      reason: r.reason,
      snapshot: r.snapshot,
      mergedAt: r.mergedAt.toISOString(),
    }));
  }
}

export const customerMergeService = new CustomerMergeService();

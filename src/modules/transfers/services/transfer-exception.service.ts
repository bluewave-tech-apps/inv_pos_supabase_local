/**
 * Transfer Discrepancy & Shortage Investigation Service
 * Feature: 011-inventory-transfers (US8: T060, US9: T063)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '../../../generated/prisma/client';
import {
  AssignInvestigatorSchema,
  SubmitInvestigationFindingsSchema,
  ListExceptionsFilterSchema,
  type AssignInvestigatorInput,
  type SubmitInvestigationFindingsInput,
  type ListExceptionsFilterInput,
} from '../schemas/transfer-exception.schema';
import { transferAuditService } from './transfer-audit.service';
import { formatQty4 } from '../utils/transfer-math';

export interface CreateTransferExceptionParams {
  transferId: bigint;
  dispatchId?: bigint | null;
  receiptId?: bigint | null;
  transferItemId: bigint;
  category:
    | 'SHORTAGE'
    | 'OVERAGE'
    | 'DAMAGED_GOODS'
    | 'WRONG_PRODUCT'
    | 'WRONG_BATCH'
    | 'WRONG_SERIAL';
  quantityExpected: string;
  quantityActual: string;
  quantityDiscrepancy: string;
  investigationNotes?: string | null;
  evidenceDocumentUrls?: string[] | null;
  actorEmployeeId?: bigint | null;
}

export class TransferExceptionService {
  private generateExceptionNumber(category: string): string {
    const year = new Date().getFullYear();
    const prefix = category === 'DAMAGED_GOODS' ? 'DMG' : 'EXC';
    const stamp = Date.now().toString().slice(-6);
    const rand = Math.floor(Math.random() * 900 + 100);
    return `${prefix}-${year}-${stamp}${rand}`;
  }

  /**
   * Automatically creates an InventoryTransferException record (SHORTAGE, DAMAGED_GOODS, etc.)
   * during destination receiving or inspection.
   */
  async createExceptionCase(
    params: CreateTransferExceptionParams,
    externalTx?: Prisma.TransactionClient
  ) {
    const db = externalTx ?? prisma;
    const exceptionNumber = this.generateExceptionNumber(params.category);

    const created = await db.inventoryTransferException.create({
      data: {
        exceptionNumber,
        transferId: params.transferId,
        dispatchId: params.dispatchId ?? null,
        receiptId: params.receiptId ?? null,
        transferItemId: params.transferItemId,
        category: params.category,
        quantityExpected: formatQty4(params.quantityExpected),
        quantityActual: formatQty4(params.quantityActual),
        quantityDiscrepancy: formatQty4(params.quantityDiscrepancy),
        status: 'OPEN',
        investigationNotes: params.investigationNotes ?? null,
        evidenceDocumentUrls: params.evidenceDocumentUrls ?? undefined,
      },
      include: {
        transferItem: {
          include: {
            inventoryItem: { select: { id: true, inventoryCode: true } },
          },
        },
      },
    });

    const transfer = await db.inventoryTransfer.findUnique({
      where: { id: params.transferId },
      select: { status: true },
    });

    await transferAuditService.recordStatusChange(
      {
        transferId: params.transferId,
        fromStatus: (transfer?.status ?? 'IN_TRANSIT') as any,
        toStatus: (params.category === 'SHORTAGE'
          ? 'UNDER_INVESTIGATION'
          : (transfer?.status ?? 'PARTIALLY_RECEIVED')) as any,
        action: `OPEN_EXCEPTION_${params.category}`,
        actorEmployeeId: params.actorEmployeeId ?? null,
        comments: `Auto-opened ${params.category} exception ${exceptionNumber} (discrepancy: ${formatQty4(params.quantityDiscrepancy)})`,
        metadata: {
          exceptionId: created.id.toString(),
          exceptionNumber,
          category: params.category,
          quantityDiscrepancy: formatQty4(params.quantityDiscrepancy),
        },
      },
      db as Prisma.TransactionClient
    );

    return created;
  }

  /**
   * Assigns an investigator to an open exception and transitions it to UNDER_INVESTIGATION.
   */
  async assignInvestigator(input: AssignInvestigatorInput) {
    const validated = AssignInvestigatorSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const exceptionId = BigInt(validated.exceptionId);
    const assignedInvestigatorEmployeeId = BigInt(validated.assignedInvestigatorEmployeeId);
    const actorEmployeeId = BigInt(validated.actorEmployeeId);

    return await prisma.$transaction(async (tx) => {
      const exc = await tx.inventoryTransferException.findFirst({
        where: {
          id: exceptionId,
          transfer: { companyId },
        },
        include: { transfer: true },
      });

      if (!exc) {
        throw new Error(`Transfer exception #${exceptionId.toString()} not found.`);
      }

      if (exc.status === 'RESOLVED' || exc.status === 'CLOSED') {
        throw new Error(`Exception ${exc.exceptionNumber} is already ${exc.status}.`);
      }

      const updated = await tx.inventoryTransferException.update({
        where: { id: exc.id },
        data: {
          assignedInvestigatorEmployeeId,
          status: 'UNDER_INVESTIGATION',
          investigationNotes: validated.notes
            ? exc.investigationNotes
              ? `${exc.investigationNotes}\n${validated.notes}`
              : validated.notes
            : exc.investigationNotes,
        },
        include: {
          assignedInvestigator: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          transfer: {
            select: { id: true, transferNumber: true, status: true },
          },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: exc.transferId,
          fromStatus: exc.transfer.status as any,
          toStatus: exc.transfer.status as any,
          action: 'ASSIGN_INVESTIGATOR',
          actorEmployeeId,
          comments: `Assigned investigator #${assignedInvestigatorEmployeeId.toString()} to exception ${exc.exceptionNumber}`,
          metadata: {
            exceptionId: exc.id.toString(),
            exceptionNumber: exc.exceptionNumber,
            assignedInvestigatorEmployeeId: assignedInvestigatorEmployeeId.toString(),
          },
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Investigator submits root cause findings, evidence URLs, and a proposed resolution.
   * Transitions exception to RESOLUTION_PROPOSED.
   */
  async submitInvestigationFindings(input: SubmitInvestigationFindingsInput) {
    const validated = SubmitInvestigationFindingsSchema.parse(input);
    const companyId = BigInt(validated.companyId);
    const exceptionId = BigInt(validated.exceptionId);
    const investigatorEmployeeId = BigInt(validated.investigatorEmployeeId);

    return await prisma.$transaction(async (tx) => {
      const exc = await tx.inventoryTransferException.findFirst({
        where: {
          id: exceptionId,
          transfer: { companyId },
        },
        include: { transfer: true },
      });

      if (!exc) {
        throw new Error(`Transfer exception #${exceptionId.toString()} not found.`);
      }

      if (exc.status === 'RESOLVED' || exc.status === 'CLOSED') {
        throw new Error(`Exception ${exc.exceptionNumber} is already ${exc.status}.`);
      }

      const updated = await tx.inventoryTransferException.update({
        where: { id: exc.id },
        data: {
          assignedInvestigatorEmployeeId:
            exc.assignedInvestigatorEmployeeId ?? investigatorEmployeeId,
          investigationNotes: validated.investigationNotes,
          evidenceDocumentUrls: validated.evidenceDocumentUrls ?? undefined,
          proposedResolution: validated.proposedResolution,
          resolutionNotes: validated.resolutionNotes ?? null,
          resolutionProposedAt: new Date(),
          status: 'RESOLUTION_PROPOSED',
        },
        include: {
          assignedInvestigator: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
          transfer: {
            select: { id: true, transferNumber: true, status: true },
          },
        },
      });

      await transferAuditService.recordStatusChange(
        {
          transferId: exc.transferId,
          fromStatus: exc.transfer.status as any,
          toStatus: exc.transfer.status as any,
          action: 'SUBMIT_INVESTIGATION_FINDINGS',
          actorEmployeeId: investigatorEmployeeId,
          comments: `Submitted investigation findings for ${exc.exceptionNumber} with proposed resolution: ${validated.proposedResolution}`,
          metadata: {
            exceptionId: exc.id.toString(),
            exceptionNumber: exc.exceptionNumber,
            proposedResolution: validated.proposedResolution,
          },
        },
        tx
      );

      return updated;
    });
  }

  /**
   * Retrieves a single exception case with full context.
   */
  async getExceptionById(companyId: string | bigint, exceptionId: string | bigint) {
    const compId = BigInt(companyId);
    const excId = BigInt(exceptionId);

    const exc = await prisma.inventoryTransferException.findFirst({
      where: {
        id: excId,
        transfer: { companyId: compId },
      },
      include: {
        transfer: {
          include: {
            sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
            destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          },
        },
        transferItem: {
          include: {
            inventoryItem: {
              include: {
                productVariant: {
                  include: {
                    product: { select: { id: true, name: true, productCode: true } },
                  },
                },
              },
            },
            uom: { select: { id: true, uomCode: true, name: true } },
          },
        },
        assignedInvestigator: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        resolvedBy: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        adjustmentTransaction: true,
      },
    });

    if (!exc) {
      throw new Error(`Transfer exception #${excId.toString()} not found.`);
    }

    return exc;
  }

  /**
   * Lists transfer exceptions filtered by transfer, category, or status.
   */
  async listExceptions(input: ListExceptionsFilterInput) {
    const validated = ListExceptionsFilterSchema.parse(input);
    const companyId = BigInt(validated.companyId);

    return await prisma.inventoryTransferException.findMany({
      where: {
        transfer: { companyId },
        ...(validated.transferId ? { transferId: BigInt(validated.transferId) } : {}),
        ...(validated.category ? { category: validated.category } : {}),
        ...(validated.status ? { status: validated.status } : {}),
      },
      include: {
        transfer: {
          select: {
            id: true,
            transferNumber: true,
            status: true,
            sourceWarehouse: { select: { id: true, warehouseCode: true, name: true } },
            destinationWarehouse: { select: { id: true, warehouseCode: true, name: true } },
          },
        },
        transferItem: {
          include: {
            inventoryItem: {
              select: {
                id: true,
                inventoryCode: true,
                productVariant: {
                  select: {
                    variantName: true,
                    product: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
        assignedInvestigator: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
        resolvedBy: {
          select: { id: true, firstName: true, lastName: true, employeeNumber: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const transferExceptionService = new TransferExceptionService();


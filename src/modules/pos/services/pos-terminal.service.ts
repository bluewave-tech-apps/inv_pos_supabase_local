/**
 * POS Terminal Management Service
 * Feature: 010-transactions-management (US1: T014)
 */

import { prisma } from '@/lib/db/prisma';
import { CreatePosTerminalSchema, type CreatePosTerminalInput } from '../schemas/pos.schema';

export interface PosTerminalDTO {
  id: string;
  companyId: string;
  branchId: string;
  branchName: string;
  storeId: string;
  storeName: string;
  defaultWarehouseId: string;
  defaultWarehouseName: string;
  code: string;
  name: string;
  ipAddress: string | null;
  isActive: boolean;
  activeSessionId: string | null;
}

export class PosTerminalService {
  /**
   * Create and register a POS Terminal bound to a Store and Assigned Warehouse
   */
  async createTerminal(
    input: CreatePosTerminalInput,
    defaultCompanyId?: string
  ): Promise<PosTerminalDTO> {
    const validated = CreatePosTerminalSchema.parse(input);
    const companyIdStr = validated.companyId || defaultCompanyId;
    if (!companyIdStr) {
      throw new Error('Company ID is required to create a POS terminal.');
    }

    const companyId = BigInt(companyIdStr);
    const branchId = BigInt(validated.branchId);
    const assignedWarehouseId = BigInt(validated.defaultWarehouseId);

    // Verify warehouse belongs to the branch and company
    const warehouse = await prisma.warehouse.findFirst({
      where: {
        id: assignedWarehouseId,
        branchId,
        branch: {
          companyId,
        },
      },
    });
    if (!warehouse) {
      throw new Error(
        `Default warehouse #${validated.defaultWarehouseId} does not belong to branch #${validated.branchId}.`
      );
    }

    const terminal = await prisma.posTerminal.create({
      data: {
        companyId,
        branchId,
        storeId: validated.storeId,
        assignedWarehouseId,
        terminalCode: validated.code.toUpperCase(),
        name: validated.name,
        ipAddress: validated.deviceIdentifier ?? null,
        isActive: validated.isActive,
      },
      include: {
        branch: true,
        store: true,
        assignedWarehouse: true,
        sessions: {
          where: { status: 'OPEN' },
          take: 1,
        },
      },
    });

    return this.mapTerminalDTO(terminal);
  }

  /**
   * List POS terminals for a company/branch
   */
  async listTerminals(params: {
    companyId: string;
    branchId?: string;
    storeId?: string;
    onlyActive?: boolean;
  }): Promise<PosTerminalDTO[]> {
    const terminals = await prisma.posTerminal.findMany({
      where: {
        companyId: BigInt(params.companyId),
        ...(params.branchId ? { branchId: BigInt(params.branchId) } : {}),
        ...(params.storeId ? { storeId: params.storeId } : {}),
        ...(params.onlyActive ? { isActive: true } : {}),
      },
      include: {
        branch: true,
        store: true,
        assignedWarehouse: true,
        sessions: {
          where: { status: 'OPEN' },
          take: 1,
        },
      },
      orderBy: { terminalCode: 'asc' },
    });

    return terminals.map((t) => this.mapTerminalDTO(t));
  }

  /**
   * Get a POS Terminal by ID
   */
  async getTerminalById(terminalId: string, companyId?: string): Promise<PosTerminalDTO> {
    const terminal = await prisma.posTerminal.findFirst({
      where: {
        id: terminalId,
        ...(companyId ? { companyId: BigInt(companyId) } : {}),
      },
      include: {
        branch: true,
        store: true,
        assignedWarehouse: true,
        sessions: {
          where: { status: 'OPEN' },
          take: 1,
        },
      },
    });

    if (!terminal) {
      throw new Error(`POS Terminal #${terminalId} not found.`);
    }

    return this.mapTerminalDTO(terminal);
  }

  private mapTerminalDTO(terminal: any): PosTerminalDTO {
    const openSession = terminal.sessions?.[0] ?? null;
    return {
      id: terminal.id,
      companyId: terminal.companyId.toString(),
      branchId: terminal.branchId.toString(),
      branchName: terminal.branch?.name ?? '',
      storeId: terminal.storeId,
      storeName: terminal.store?.name ?? '',
      defaultWarehouseId: terminal.assignedWarehouseId.toString(),
      defaultWarehouseName: terminal.assignedWarehouse?.name ?? '',
      code: terminal.terminalCode,
      name: terminal.name,
      ipAddress: terminal.ipAddress,
      isActive: terminal.isActive,
      activeSessionId: openSession ? openSession.id.toString() : null,
    };
  }
}

export const posTerminalService = new PosTerminalService();

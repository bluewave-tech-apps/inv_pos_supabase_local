/**
 * Supplier Contact Service
 * Feature: 009-supplier-management (US2: T025)
 * Manages commercial personnel directory and atomic primary contact resolution.
 * @module modules/suppliers/services/supplier-contact.service
 */

import { prisma } from '@/lib/db/prisma';
import type {
  SupplierContactDTO,
  CreateSupplierContactRequest,
  UpdateSupplierContactRequest,
} from '../types/supplier.types';
import {
  CreateSupplierContactRequestSchema,
  UpdateSupplierContactRequestSchema,
} from '../schemas/supplier-contact.schema';

export class SupplierContactService {
  /**
   * Create a new contact for a supplier
   */
  async createContact(request: CreateSupplierContactRequest): Promise<SupplierContactDTO> {
    const validated = CreateSupplierContactRequestSchema.parse(request);
    const supplierId = BigInt(validated.supplierId);

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
    });
    if (!supplier) {
      throw new Error('Supplier not found');
    }

    const created = await prisma.$transaction(async (tx) => {
      // 1. If this new contact is primary, clear primary on any existing contacts
      if (validated.isPrimary) {
        await tx.supplierContact.updateMany({
          where: { supplierId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      // 2. Create the contact
      return await tx.supplierContact.create({
        data: {
          supplierId,
          name: validated.name,
          title: validated.title ?? null,
          department: validated.department ?? null,
          email: validated.email || null,
          phone: validated.phone ?? null,
          mobile: validated.mobile ?? null,
          isPrimary: validated.isPrimary ?? false,
          notes: validated.notes ?? null,
        },
      });
    });

    return this.mapToDTO(created);
  }

  /**
   * Update contact details
   */
  async updateContact(request: UpdateSupplierContactRequest): Promise<SupplierContactDTO> {
    const validated = UpdateSupplierContactRequestSchema.parse(request);
    const id = BigInt(validated.id);

    const existing = await prisma.supplierContact.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new Error('Supplier contact not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      // If toggling to primary, unset others for this supplier
      if (validated.isPrimary === true) {
        await tx.supplierContact.updateMany({
          where: {
            supplierId: existing.supplierId,
            id: { not: id },
            isPrimary: true,
          },
          data: { isPrimary: false },
        });
      }

      const data: any = {};
      if (validated.name !== undefined) data.name = validated.name;
      if (validated.title !== undefined) data.title = validated.title;
      if (validated.department !== undefined) data.department = validated.department;
      if (validated.email !== undefined) data.email = validated.email || null;
      if (validated.phone !== undefined) data.phone = validated.phone;
      if (validated.mobile !== undefined) data.mobile = validated.mobile;
      if (validated.isPrimary !== undefined) data.isPrimary = validated.isPrimary;
      if (validated.isActive !== undefined) data.isActive = validated.isActive;
      if (validated.notes !== undefined) data.notes = validated.notes;

      return await tx.supplierContact.update({
        where: { id },
        data,
      });
    });

    return this.mapToDTO(updated);
  }

  /**
   * Get contact by ID
   */
  async getContactById(id: string): Promise<SupplierContactDTO | null> {
    const contact = await prisma.supplierContact.findUnique({
      where: { id: BigInt(id) },
    });

    if (!contact) return null;
    return this.mapToDTO(contact);
  }

  /**
   * List all contacts for a supplier
   */
  async listContacts(supplierId: string): Promise<SupplierContactDTO[]> {
    const contacts = await prisma.supplierContact.findMany({
      where: { supplierId: BigInt(supplierId) },
      orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
    });

    return contacts.map((c) => this.mapToDTO(c));
  }

  /**
   * Delete contact
   */
  async deleteContact(id: string): Promise<void> {
    await prisma.supplierContact.delete({
      where: { id: BigInt(id) },
    });
  }

  private mapToDTO(c: any): SupplierContactDTO {
    return {
      id: c.id.toString(),
      supplierId: c.supplierId.toString(),
      name: c.name,
      title: c.title ?? null,
      department: c.department ?? null,
      email: c.email ?? null,
      phone: c.phone ?? null,
      mobile: c.mobile ?? null,
      isPrimary: c.isPrimary,
      isActive: c.isActive ?? true,
      notes: c.notes ?? null,
      createdAt: c.createdAt.toISOString(),
    };
  }
}


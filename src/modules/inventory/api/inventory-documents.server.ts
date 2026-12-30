/**
 * Inventory Documents & Compliance Attachments Server Functions
 * Feature: 006-inventory-items-tracking (US7 / T060)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import {
  AttachItemDocumentMetadataSchema,
  GetDocumentDownloadUrlSchema,
  DeleteItemDocumentSchema,
} from '../schemas/inventory-documents.schema'
import {
  getItemDocuments,
  attachItemDocumentMetadata,
  deleteItemDocument,
  generateDocumentDownloadUrl,
} from '../services/inventory-documents.service'

export const getItemDocumentsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ inventoryItemId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'inventory.items.view',
    })
    return getItemDocuments(ctx.companyId, BigInt(data.inventoryItemId))
  })

export const attachItemDocumentMetadataServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => AttachItemDocumentMetadataSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'inventory.documents.manage',
      isMutation: true,
    })
    return attachItemDocumentMetadata(ctx.companyId, data, ctx.employeeId)
  })

export const deleteItemDocumentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => DeleteItemDocumentSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'inventory.documents.manage',
      isMutation: true,
    })
    return deleteItemDocument(ctx.companyId, data, ctx.employeeId)
  })

export const getDocumentDownloadUrlServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => GetDocumentDownloadUrlSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: 'inventory.items.view',
    })
    return generateDocumentDownloadUrl(ctx.companyId, data)
  })


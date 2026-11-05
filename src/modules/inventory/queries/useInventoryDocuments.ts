/**
 * TanStack Query Hooks for Inventory Compliance Documents
 * Feature: 006-inventory-items-tracking (US7 / T061)
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getItemDocumentsServerFn,
  attachItemDocumentMetadataServerFn,
  deleteItemDocumentServerFn,
  getDocumentDownloadUrlServerFn,
} from '../api/inventory-documents.server'
import type {
  AttachItemDocumentMetadataInput,
  DeleteItemDocumentInput,
} from '../schemas/inventory-documents.schema'

export const inventoryDocumentKeys = {
  all: ['inventory-documents'] as const,
  list: (inventoryItemId: string) => [...inventoryDocumentKeys.all, 'list', inventoryItemId] as const,
}

export function useItemDocumentsQuery(inventoryItemId: string) {
  return useQuery({
    queryKey: inventoryDocumentKeys.list(inventoryItemId),
    queryFn: () => getItemDocumentsServerFn({ data: { inventoryItemId } }),
    enabled: Boolean(inventoryItemId),
  })
}

export function useAttachDocumentMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AttachItemDocumentMetadataInput) =>
      attachItemDocumentMetadataServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryDocumentKeys.list(inventoryItemId) })
      queryClient.invalidateQueries({
        queryKey: ['inventory-items', 'detail', inventoryItemId],
      })
    },
  })
}

export function useDeleteDocumentMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: DeleteItemDocumentInput) =>
      deleteItemDocumentServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryDocumentKeys.list(inventoryItemId) })
      queryClient.invalidateQueries({
        queryKey: ['inventory-items', 'detail', inventoryItemId],
      })
    },
  })
}

export function useGetDocumentDownloadUrlMutation() {
  return useMutation({
    mutationFn: ({ documentId }: { documentId: string }) =>
      getDocumentDownloadUrlServerFn({ data: { documentId, expiresInSeconds: 900 } }),
  })
}


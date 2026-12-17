/**
 * Company Operations Dashboard TanStack Query API Hooks & Export/Notification Mutations
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/hooks/useDashboardApi
 */

import {
  keepPreviousData,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import type { DashboardExportDataset } from '../schemas/dashboard-export.schema'
import type {
  DashboardApiSuccess,
  DashboardAuthorizationMetadata,
  DashboardPaginationMeta,
} from '../types/dashboard.types'

export interface DashboardQueryParams {
  branch_id?: string
  warehouse_id?: string
  date_from?: string
  date_to?: string
  search?: string
  status?: string
  page?: number
  page_size?: number
  lookback_days?: number
  granularity?: 'day' | 'week' | 'month'
}

export class DashboardClientError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function resolveAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {}
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  }
  return headers
}

export function buildDashboardQueryString(params?: DashboardQueryParams): string {
  if (!params) return ''
  const sp = new URLSearchParams()
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, String(val))
    }
  }
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

export async function dashboardFetch<T>(
  path: string,
  params?: DashboardQueryParams,
): Promise<{ data: T; pagination: DashboardPaginationMeta | null }> {
  const authHeaders = await resolveAuthHeaders()
  const qs = buildDashboardQueryString(params)
  const response = await fetch(`${path}${qs}`, {
    method: 'GET',
    headers: authHeaders,
    credentials: 'include',
  })

  const json = (await response.json().catch(() => null)) as
    | DashboardApiSuccess<T>
    | { success: false; error?: { code?: string; message?: string } }
    | null

  if (!response.ok || !json?.success) {
    const errObj = json && 'error' in json ? json.error : undefined
    throw new DashboardClientError(
      errObj?.message ?? `Request failed with status ${response.status}`,
      response.status,
      errObj?.code,
    )
  }

  return {
    data: json.data,
    pagination: json.meta?.pagination ?? null,
  }
}

export function useDashboardPermissions(enabled = true) {
  return useQuery({
    queryKey: ['dashboard', 'auth', 'permissions'],
    queryFn: async () => {
      const res = await dashboardFetch<DashboardAuthorizationMetadata>(
        '/api/dashboard/auth/permissions',
      )
      return res.data
    },
    enabled,
    staleTime: 60_000,
    retry: 1,
  })
}

export interface UseDashboardQueryOptions {
  staleTime?: number
  keepPrevious?: boolean
}

export function useDashboardQuery<T>(
  queryKey: QueryKey,
  path: string,
  params?: DashboardQueryParams,
  enabled = true,
  options?: UseDashboardQueryOptions,
) {
  return useQuery({
    queryKey: [...queryKey, params ?? {}],
    queryFn: () => dashboardFetch<T>(path, params),
    enabled,
    staleTime: options?.staleTime ?? 20_000,
    placeholderData: options?.keepPrevious === false ? undefined : keepPreviousData,
    retry: (failureCount, error) => {
      if (error instanceof DashboardClientError && error.status >= 400 && error.status < 500) {
        return false
      }
      return failureCount < 1
    },
  })
}

export function useDashboardAnalyticsQuery<T>(
  queryKey: QueryKey,
  path: string,
  params?: DashboardQueryParams,
  enabled = true,
) {
  return useDashboardQuery<T>(queryKey, path, params, enabled, {
    staleTime: 60_000,
    keepPrevious: true,
  })
}

export function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

export function useInViewOnce(rootMargin = '120px') {
  const ref = useRef<HTMLDivElement | null>(null)
  const [isInView, setIsInView] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (isInView) return
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInView(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsInView(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [isInView, rootMargin])

  return { ref, isInView }
}

export function extractDashboardRows<T = Record<string, unknown>>(data: unknown): T[] {
  if (!data) return []
  if (Array.isArray(data)) return data as T[]
  if (typeof data === 'object') {
    const obj = data as { items?: unknown; rows?: unknown; issues?: unknown }
    if (Array.isArray(obj.items)) return obj.items as T[]
    if (Array.isArray(obj.rows)) return obj.rows as T[]
    if (Array.isArray(obj.issues)) return obj.issues as T[]
  }
  return []
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (notificationId: string) => {
      const headers = await resolveAuthHeaders()
      const res = await fetch(`/api/dashboard/notifications/${notificationId}/read`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        credentials: 'include',
        body: '{}',
      })
      if (!res.ok) {
        throw new Error('Failed to mark notification as read')
      }
      return res.json()
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] })
    },
  })
}

export function useAcknowledgeNotification() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (notificationId: string) => {
      const headers = await resolveAuthHeaders()
      const res = await fetch(`/api/dashboard/notifications/${notificationId}/acknowledge`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        credentials: 'include',
        body: '{}',
      })
      if (!res.ok) {
        throw new Error('Failed to acknowledge notification')
      }
      return res.json()
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] })
    },
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const headers = await resolveAuthHeaders()
      const res = await fetch('/api/dashboard/notifications/read-all', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        credentials: 'include',
        body: '{}',
      })
      if (!res.ok) {
        throw new Error('Failed to mark all notifications as read')
      }
      return res.json()
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] })
    },
  })
}

export function useDashboardExport() {
  return useMutation({
    mutationFn: async (payload: {
      dataset: DashboardExportDataset
      format: 'csv' | 'xlsx'
      filters?: {
        branch_id?: string
        warehouse_id?: string
        date_from?: string
        date_to?: string
        search?: string
        status?: string
      }
      columns?: string[]
    }) => {
      const headers = await resolveAuthHeaders()
      const response = await fetch('/api/dashboard/export', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      })

      if (response.status === 202) {
        const queued = await response.json()
        const downloadUrl = queued?.data?.downloadUrl as string | undefined
        if (!downloadUrl) {
          throw new Error('Async export job created without download URL')
        }
        const dlRes = await fetch(downloadUrl, {
          method: 'GET',
          headers,
          credentials: 'include',
        })
        if (!dlRes.ok) {
          throw new Error('Failed to download queued export')
        }
        const blob = await dlRes.blob()
        triggerBlobDownload(blob, `${payload.dataset}.${payload.format}`)
        return { mode: 'async' as const }
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => null)
        throw new Error(errJson?.error?.message ?? `Export failed (${response.status})`)
      }

      const disposition = response.headers.get('content-disposition') ?? ''
      const match = /filename="([^"]+)"/.exec(disposition)
      const fileName = match?.[1] ?? `${payload.dataset}.${payload.format}`
      const blob = await response.blob()
      triggerBlobDownload(blob, fileName)
      return { mode: 'sync' as const }
    },
  })
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  if (typeof window === 'undefined') return
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

import { useCallback, useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  CouponCodesTable,
  type CouponCampaignOptionDto,
  type CouponListFilters,
  type PaginatedCouponsResponse,
} from '@/modules/promotions/components/CouponCodesTable'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  disableCouponServerFn,
  listCouponCampaignsServerFn,
  listCouponsServerFn,
} from '@/modules/promotions/api/coupons.api'

export const Route = createFileRoute('/promotions/coupons/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.couponsTitle'),
      description: i18n.t('promotions:meta.couponsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CouponsListRoute,
})

const DEFAULT_FILTERS: CouponListFilters = {
  validity: 'ALL',
  usage: 'ALL',
}
const EMPTY_ITEMS: PaginatedCouponsResponse['items'] = []
const EMPTY_CAMPAIGNS: CouponCampaignOptionDto[] = []

function CouponsListRoute() {
  const { t } = useTranslation('promotions')
  const queryClient = useQueryClient()
  const [filters, setFilters] = useState<CouponListFilters>(DEFAULT_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const queryParams = useMemo(
    () => ({
      companyId: '1',
      search: filters.search,
      status: filters.status,
      campaignId: filters.campaignId,
      validity: filters.validity,
      usage: filters.usage,
      page,
      pageSize,
    }),
    [filters, page, pageSize],
  )

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery<PaginatedCouponsResponse>({
    queryKey: ['promotions', 'coupons', queryParams],
    queryFn: async () =>
      (await listCouponsServerFn({
        data: queryParams,
      })) as PaginatedCouponsResponse,
    placeholderData: keepPreviousData,
  })

  const { data: campaignsRaw } = useQuery<CouponCampaignOptionDto[]>({
    queryKey: ['promotions', 'coupon-campaigns'],
    queryFn: async () => {
      const res = (await listCouponCampaignsServerFn({
        data: { companyId: '1' },
      })) as Array<{ id: string; name: string; campaignType?: string }>
      return res.map((c) => ({
        id: String(c.id),
        name: c.name,
        campaignType: c.campaignType,
      }))
    },
    staleTime: 60_000,
  })

  const disableMutation = useMutation({
    mutationFn: async (input: { couponId: string; reason: string }) =>
      await disableCouponServerFn({
        data: {
          companyId: '1',
          couponId: input.couponId,
          reason: input.reason,
        },
      }),
    onSuccess: async () => {
      toast.success(t('coupons.disableSuccess'))
      await queryClient.invalidateQueries({ queryKey: ['promotions', 'coupons'] })
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : t('coupons.disableFailed'),
      )
    },
  })

  const handleFiltersChange = useCallback((next: CouponListFilters) => {
    setFilters(next)
    setPage(1)
  }, [])

  const handlePageSizeChange = useCallback((nextSize: number) => {
    setPageSize(nextSize)
    setPage(1)
  }, [])

  const handleDisable = useCallback(
    async (couponId: string, reason: string) => {
      await disableMutation.mutateAsync({ couponId, reason })
    },
    [disableMutation],
  )

  return (
    <ScreenGuard screenKey="promotions.coupons.codes">
      <div className="p-6 max-w-7xl mx-auto">
        <CouponCodesTable
          coupons={data?.items ?? EMPTY_ITEMS}
          campaigns={campaignsRaw ?? EMPTY_CAMPAIGNS}
          total={data?.total ?? 0}
          page={data?.page ?? page}
          pageSize={data?.pageSize ?? pageSize}
          totalPages={data?.totalPages ?? 1}
          filters={filters}
          isLoading={isLoading}
          isFetching={isFetching}
          errorMessage={
            error
              ? error instanceof Error
                ? error.message
                : t('coupons.loadFailed')
              : null
          }
          onRetry={() => void refetch()}
          onFiltersChange={handleFiltersChange}
          onPageChange={setPage}
          onPageSizeChange={handlePageSizeChange}
          onDisable={handleDisable}
        />
      </div>
    </ScreenGuard>
  )
}

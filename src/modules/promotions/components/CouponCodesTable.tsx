import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  AlertTriangle,
  Ban,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocaleDate } from '@/lib/i18n/format'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type {
  CouponUsageFilter,
  CouponValidityFilter,
} from '../schemas/coupon.schema'

export type CouponCodeStatus =
  | 'CREATED'
  | 'ASSIGNED'
  | 'RESERVED'
  | 'REDEEMED'
  | 'PARTIALLY_REDEEMED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'DISABLED'

export interface CouponCampaignOptionDto {
  id: string
  name: string
  campaignType?: string
}

export interface CouponListItemDto {
  id: string
  companyId: string
  campaignId: string
  code: string
  codeNormalized: string
  status: CouponCodeStatus | string
  maxRedemptions: number
  currentRedemptions: number
  reservedCount: number
  assignedCustomerId: string | null
  validFrom: string
  validTo: string
  disabledReason: string | null
  createdAt: string
  campaign?: {
    id: string
    name: string
    promotionId: string
    campaignType?: string
  } | null
}

export interface PaginatedCouponsResponse {
  items: CouponListItemDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface CouponListFilters {
  search?: string
  status?: CouponCodeStatus
  campaignId?: string
  validity: CouponValidityFilter
  usage: CouponUsageFilter
}

interface CouponCodesTableProps {
  coupons: CouponListItemDto[]
  campaigns: CouponCampaignOptionDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  filters: CouponListFilters
  isLoading: boolean
  isFetching?: boolean
  errorMessage?: string | null
  onRetry?: () => void
  onFiltersChange: (next: CouponListFilters) => void
  onPageChange: (nextPage: number) => void
  onPageSizeChange: (nextPageSize: number) => void
  onDisable: (couponId: string, reason: string) => Promise<void>
}

const COUPON_STATUS_OPTIONS: CouponCodeStatus[] = [
  'CREATED',
  'ASSIGNED',
  'RESERVED',
  'REDEEMED',
  'PARTIALLY_REDEEMED',
  'EXPIRED',
  'CANCELLED',
  'DISABLED',
]

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const

const EMPTY_COUPONS: CouponListItemDto[] = []

function getCouponStatusBadgeVariant(
  status: string,
): 'default' | 'secondary' | 'destructive' | 'warning' | 'success' | 'info' | 'outline' {
  switch (status) {
    case 'CREATED':
    case 'ASSIGNED':
      return 'info'
    case 'RESERVED':
    case 'PARTIALLY_REDEEMED':
      return 'warning'
    case 'REDEEMED':
      return 'success'
    case 'DISABLED':
    case 'CANCELLED':
    case 'EXPIRED':
      return 'destructive'
    default:
      return 'outline'
  }
}

export function CouponCodesTable({
  coupons = EMPTY_COUPONS,
  campaigns,
  total,
  page,
  pageSize,
  totalPages,
  filters,
  isLoading,
  isFetching = false,
  errorMessage,
  onRetry,
  onFiltersChange,
  onPageChange,
  onPageSizeChange,
  onDisable,
}: CouponCodesTableProps) {
  const { t, i18n } = useTranslation('promotions')
  const [searchInput, setSearchInput] = useState(filters.search ?? '')
  const [disablingId, setDisablingId] = useState<string | null>(null)

  useEffect(() => {
    setSearchInput(filters.search ?? '')
  }, [filters.search])

  useEffect(() => {
    const trimmed = searchInput.trim() || undefined
    if (trimmed === (filters.search?.trim() || undefined)) return

    const timer = window.setTimeout(() => {
      onFiltersChange({ ...filters, search: trimmed })
    }, 300)

    return () => window.clearTimeout(timer)
  }, [searchInput, filters, onFiltersChange])

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      filters.status ||
      filters.campaignId ||
      filters.validity !== 'ALL' ||
      filters.usage !== 'ALL',
  )

  const columns = useMemo<ColumnDef<CouponListItemDto>[]>(
    () => [
      {
        accessorKey: 'code',
        header: t('coupons.colCode'),
        cell: ({ row }) => (
          <Link
            to="/promotions/coupons/$couponId"
            params={{ couponId: String(row.original.id) }}
            className="font-mono font-bold text-primary hover:underline"
          >
            {row.original.code}
          </Link>
        ),
      },
      {
        id: 'campaign',
        header: t('coupons.colCampaign'),
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.campaign?.name ?? row.original.campaignId}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: t('coupons.colStatus'),
        cell: ({ row }) => (
          <Badge variant={getCouponStatusBadgeVariant(row.original.status)}>
            {t(`couponStatus.${row.original.status}`, {
              defaultValue: row.original.status,
            })}
          </Badge>
        ),
      },
      {
        id: 'redemptionsCap',
        header: t('coupons.colRedemptionsCap'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.currentRedemptions} / {row.original.maxRedemptions}
          </span>
        ),
      },
      {
        accessorKey: 'reservedCount',
        header: t('coupons.colReserved'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.reservedCount}</span>
        ),
      },
      {
        accessorKey: 'validTo',
        header: t('coupons.colValidUntil'),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatLocaleDate(row.original.validTo, i18n.language)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('coupons.colActions'),
        cell: ({ row }) => {
          const coupon = row.original
          const couponIdStr = String(coupon.id)
          return (
            <div className="flex items-center gap-1">
              <Link
                to="/promotions/coupons/$couponId"
                params={{ couponId: couponIdStr }}
              >
                <Button variant="ghost" size="icon">
                  <Eye className="h-4 w-4" />
                </Button>
              </Link>
              {coupon.status !== 'DISABLED' && (
                <PermissionGate permission="promotions.coupon.disable">
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={disablingId === couponIdStr}
                    title={t('coupons.disableCouponTooltip')}
                    onClick={async () => {
                      setDisablingId(couponIdStr)
                      try {
                        await onDisable(
                          couponIdStr,
                          t('coupons.disabledByOperatorReason'),
                        )
                      } finally {
                        setDisablingId((prev) => (prev === couponIdStr ? null : prev))
                      }
                    }}
                  >
                    <Ban className="h-4 w-4 text-destructive" />
                  </Button>
                </PermissionGate>
              )}
            </div>
          )
        },
      },
    ],
    [t, i18n.language, onDisable, disablingId],
  )

  const table = useReactTable({
    data: coupons,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: totalPages,
  })

  const fromRecord = total === 0 ? 0 : (page - 1) * pageSize + 1
  const toRecord = total === 0 ? 0 : Math.min(total, page * pageSize)

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-xl">{t('coupons.registryTitle')}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('coupons.registrySubtitle')}
          </p>
        </div>
        <Badge variant="secondary" className="self-start sm:self-auto font-mono">
          {t('coupons.totalCount', { count: total })}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Search & Filter Toolbar */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="ps-9 font-mono uppercase"
              placeholder={t('coupons.searchPlaceholder')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Select
            value={filters.status ?? 'ALL'}
            onValueChange={(val) =>
              onFiltersChange({
                ...filters,
                status: val === 'ALL' ? undefined : (val as CouponCodeStatus),
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t('coupons.filterStatusPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('common.allStatuses')}</SelectItem>
              {COUPON_STATUS_OPTIONS.map((st) => (
                <SelectItem key={st} value={st}>
                  {t(`couponStatus.${st}`, { defaultValue: st })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.campaignId ?? 'ALL'}
            onValueChange={(val) =>
              onFiltersChange({
                ...filters,
                campaignId: val === 'ALL' ? undefined : val,
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t('coupons.filterCampaignPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('coupons.allCampaigns')}</SelectItem>
              {campaigns.map((camp) => (
                <SelectItem key={camp.id} value={camp.id}>
                  {camp.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.validity}
            onValueChange={(val) =>
              onFiltersChange({
                ...filters,
                validity: val as CouponValidityFilter,
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t('coupons.filterValidityPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('coupons.validityAll')}</SelectItem>
              <SelectItem value="ACTIVE">{t('coupons.validityActive')}</SelectItem>
              <SelectItem value="EXPIRED">{t('coupons.validityExpired')}</SelectItem>
              <SelectItem value="UPCOMING">{t('coupons.validityUpcoming')}</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Select
              value={filters.usage}
              onValueChange={(val) =>
                onFiltersChange({
                  ...filters,
                  usage: val as CouponUsageFilter,
                })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t('coupons.filterUsagePlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('coupons.usageAll')}</SelectItem>
                <SelectItem value="UNUSED">{t('coupons.usageUnused')}</SelectItem>
                <SelectItem value="PARTIALLY_USED">
                  {t('coupons.usagePartiallyUsed')}
                </SelectItem>
                <SelectItem value="EXHAUSTED">{t('coupons.usageExhausted')}</SelectItem>
                <SelectItem value="RESERVED">{t('coupons.usageReserved')}</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title={t('coupons.clearFilters')}
                onClick={() => {
                  setSearchInput('')
                  onFiltersChange({
                    search: undefined,
                    status: undefined,
                    campaignId: undefined,
                    validity: 'ALL',
                    usage: 'ALL',
                  })
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {errorMessage && (
          <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-4 py-2.5 text-xs text-[var(--status-rose-text)]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {onRetry && (
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                <RotateCcw className="me-1.5 h-3.5 w-3.5" />
                {t('coupons.retry')}
              </Button>
            )}
          </div>
        )}

        {/* Table */}
        <div
          className={
            isFetching && !isLoading
              ? 'opacity-70 transition-opacity'
              : 'transition-opacity'
          }
        >
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => (
                    <TableHead key={header.id}>
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {t('coupons.loadingCodes')}
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {t('coupons.emptyCodes')}
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer */}
        {total > 0 && (
          <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface-subtle px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {t('coupons.showingRange', {
                  from: fromRecord,
                  to: toRecord,
                  total,
                })}
              </span>
              <span className="text-border-strong">|</span>
              <div className="flex items-center gap-1.5">
                <span>{t('coupons.perPage')}</span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(val) => onPageSizeChange(Number(val))}
                >
                  <SelectTrigger className="h-7 w-20 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((sz) => (
                      <SelectItem key={sz} value={String(sz)}>
                        {sz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-1 self-end sm:self-auto">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={page <= 1 || isFetching}
                title={t('coupons.firstPage')}
                onClick={() => onPageChange(1)}
              >
                <ChevronsLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={page <= 1 || isFetching}
                title={t('common.previous')}
                onClick={() => onPageChange(Math.max(1, page - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
              <span className="px-2 font-mono text-xs text-foreground">
                {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={page >= totalPages || isFetching}
                title={t('common.next')}
                onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              >
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7"
                disabled={page >= totalPages || isFetching}
                title={t('coupons.lastPage')}
                onClick={() => onPageChange(totalPages)}
              >
                <ChevronsRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

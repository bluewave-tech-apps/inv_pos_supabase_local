import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  Ban,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import i18n from '@/lib/i18n'
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import {
  getCompanyRelatedUsersServerFn,
  listBranchesServerFn,
  listCompaniesServerFn,
} from '@/modules/organization/api/organization.server'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { requirePermission } from '@/modules/rbac/utils/route-guards'

interface AdminBusinessActivityItem {
  businessActivityId: number | string
  isPrimary: boolean
  businessActivity?: {
    id: number | string
    code: string
    name: string
    description?: string | null
    isActive: boolean
  } | null
}

interface AdminCompany {
  id: string
  code: string
  legalName: string
  commercialName?: string | null
  taxNumber?: string | null
  registrationNumber?: string | null
  country?: { name?: string | null } | null
  defaultCurrency?: { code?: string | null } | null
  email?: string | null
  phone?: string | null
  isActive: boolean
  branchesCount: number
  businessActivities?: AdminBusinessActivityItem[]
}

interface AdminBranch {
  id: string
  name: string
  branchCode: string
}

interface AdminUserRole {
  id: number | string
  key: string
  name: string
}

interface AdminUser {
  id: string
  authUserId?: string | null
  employeeNumber: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  phone?: string | null
  jobTitle?: string | null
  departmentId?: string | null
  departmentName?: string | null
  departmentCode?: string | null
  primaryBranchId: string
  primaryBranchName: string
  primaryBranchCode: string
  status: string
  isPasswordChanged: boolean
  isAuthLinked: boolean
  roles?: AdminUserRole[]
  invitedAt?: string | null
  joinedAt?: string | null
  createdAt: string
  updatedAt: string
}

const EMPLOYEE_STATUS_FILTER_OPTIONS = [
  'ALL',
  'ACTIVE',
  'INVITED',
  'DRAFT',
  'SUSPENDED',
  'DEACTIVATED',
  'BLOCKED',
  'PENDING_VERIFICATION',
] as const

export const Route = createFileRoute('/admin/')({
  beforeLoad: async () => {
    await requirePermission('organization.company.view', '/admin')
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t(
        'admin:seo.indexTitle',
        'Enterprise Administration & Companies | Enterprise POS & Inventory',
      ),
      description: i18n.t(
        'admin:seo.indexDesc',
        'Manage corporate entities, registered business activities, branch directories, and corporate staff access.',
      ),
    }),
  }),
  component: AdminDashboardPage,
})

function AdminDashboardPage() {
  const { t, i18n: i18nHook } = useTranslation()
  const navigate = useNavigate()
  const { isAuthenticated, isHydrated, isLoading: isAuthLoading } = useAuth()

  useEffect(() => {
    if (isHydrated && !isAuthLoading && !isAuthenticated) {
      void navigate({ to: '/auth/login' })
    }
  }, [isHydrated, isAuthLoading, isAuthenticated, navigate])

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('')

  const { profile, hasPermission } = useAuthorization()
  const isSuperAdmin =
    profile?.effectivePermissions?.includes('*') ||
    profile?.effectivePermissions?.includes('system.super_admin') ||
    (profile?.roles || []).some((r) => r.roleKey === 'super_admin')

  const canEditCompany = isSuperAdmin || hasPermission('organization.company.update')

  const [searchInput, setSearchInput] = useState<string>('')
  const [debouncedSearch, setDebouncedSearch] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [branchFilter, setBranchFilter] = useState<string>('ALL')
  const [page, setPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(10)

  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState<boolean>(false)

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput)
      setPage(1)
    }, 300)
    return () => clearTimeout(handler)
  }, [searchInput])

  // 1. Fetch all companies
  const {
    data: companies = [],
    isLoading: isCompaniesLoading,
    isError: isCompaniesError,
    isRefetching: isCompaniesRefetching,
    refetch: refetchCompanies,
  } = useQuery({
    queryKey: ['admin', 'companies'],
    queryFn: async (): Promise<AdminCompany[]> => {
      const res = await listCompaniesServerFn()
      return res as AdminCompany[]
    },
    enabled: isAuthenticated,
  })

  // Keep selectedCompanyId valid whenever companies list loads or updates
  useEffect(() => {
    if (companies.length === 0) {
      if (selectedCompanyId) setSelectedCompanyId('')
      return
    }
    if (!selectedCompanyId || !companies.some((c) => c.id === selectedCompanyId)) {
      setSelectedCompanyId(companies[0].id)
    }
  }, [companies, selectedCompanyId])

  const activeCompany = useMemo(() => {
    return companies.find((c) => c.id === selectedCompanyId) || companies[0] || null
  }, [companies, selectedCompanyId])

  // 2. Fetch branches for selected company
  const {
    data: branches = [],
    isError: isBranchesError,
    isRefetching: isBranchesRefetching,
    refetch: refetchBranches,
  } = useQuery({
    queryKey: ['admin', 'branches', selectedCompanyId],
    queryFn: async (): Promise<AdminBranch[]> => {
      if (!selectedCompanyId) return []
      const res = await listBranchesServerFn({ data: selectedCompanyId })
      return res as AdminBranch[]
    },
    enabled: !!selectedCompanyId && isAuthenticated,
  })

  // 3. Fetch related users for selected company with filters and pagination
  const {
    data: usersData,
    isLoading: isUsersLoading,
    isError: isUsersError,
    isRefetching: isUsersRefetching,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: [
      'admin',
      'company-users',
      selectedCompanyId,
      debouncedSearch,
      statusFilter,
      branchFilter,
      page,
      pageSize,
    ],
    queryFn: async () => {
      if (!selectedCompanyId) {
        return {
          users: [] as AdminUser[],
          total: 0,
          limit: pageSize,
          offset: 0,
          page: 1,
          totalPages: 1,
        }
      }
      return await getCompanyRelatedUsersServerFn({
        data: {
          companyId: selectedCompanyId,
          search: debouncedSearch || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          branchId: branchFilter !== 'ALL' ? branchFilter : undefined,
          limit: pageSize,
          offset: (page - 1) * pageSize,
        },
      })
    },
    enabled: !!selectedCompanyId && isAuthenticated,
  })

  const usersList = (usersData?.users || []) as AdminUser[]
  const totalUsers = usersData?.total || 0
  const totalPages = usersData?.totalPages || 1

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const handleRefreshAll = () => {
    void refetchCompanies()
    void refetchBranches()
    void refetchUsers()
  }

  const handleViewUserDetails = (user: AdminUser) => {
    setSelectedUser(user)
    setIsDetailsOpen(true)
  }

  const formatDate = (dateStr?: string | null) =>
    formatLocaleDate(dateStr, i18nHook.language)

  const getStatusLabel = (status: string) => {
    if (status === 'ALL') return t('admin.allStatuses')
    return t(`admin.statuses.${status}`, status)
  }

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" />
            {t('admin.statuses.ACTIVE')}
          </span>
        )
      case 'INVITED':
      case 'PENDING_VERIFICATION':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" />
            {t(`admin.statuses.${status}`, status)}
          </span>
        )
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-slate-500/20">
            {t('admin.statuses.DRAFT')}
          </span>
        )
      case 'SUSPENDED':
      case 'DEACTIVATED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <Ban className="h-3 w-3" />
            {t(`admin.statuses.${status}`, status)}
          </span>
        )
      case 'BLOCKED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 border border-rose-500/30">
            <ShieldAlert className="h-3 w-3" />
            {t('admin.statuses.BLOCKED')}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {status}
          </span>
        )
    }
  }

  if (!isHydrated || isAuthLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <RefreshCw className="h-6 w-6 animate-spin text-primary-text" />
        <p className="text-xs text-muted-foreground font-mono">{t('admin.authenticating')}</p>
      </div>
    )
  }

  const hasAnyError = isCompaniesError || isBranchesError || isUsersError
  const isRefreshing = isCompaniesRefetching || isBranchesRefetching || isUsersRefetching

  return (
    <div className="space-y-6">
      {/* Page Header with Company Badge & Refresh */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                {t('admin.enterpriseTitle')}
              </h1>
              <p className="text-xs text-muted-foreground">{t('admin.enterpriseSubtitle')}</p>
            </div>
          </div>
        </div>

        {/* Single Company Read-Only Badge and Refresh Action */}
        <div className="flex flex-wrap items-center gap-2.5">
          {activeCompany && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 shadow-xs">
              <Building2 className="h-4 w-4 text-amber-500 shrink-0" />
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[220px]">
                  {activeCompany.legalName}
                </span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                  ({activeCompany.code})
                </span>
              </div>
            </div>
          )}

          {/* Refresh Action */}
          <Button
            variant="ghost"
            size="icon"
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="h-9 w-9 text-muted-foreground hover:text-primary-text hover:bg-secondary/70"
            title={t('common.actions.refresh')}
            aria-label={t('common.actions.refresh')}
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-primary-text' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {hasAnyError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{t('admin.fallbacks.loadError')}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefreshAll}
            className="h-7 text-xs border-rose-500/30 hover:bg-rose-500/10"
          >
            {t('admin.fallbacks.retry')}
          </Button>
        </div>
      )}

      {/* Selected Company Overview & Business Activities */}
      {!isCompaniesLoading && !isCompaniesError && !activeCompany && (
        <Card className="border border-dashed border-border bg-card shadow-xs">
          <CardContent className="py-8 text-center text-xs text-muted-foreground">
            {t('admin.fallbacks.noCompaniesFound')}
          </CardContent>
        </Card>
      )}

      {activeCompany && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Company Details Card */}
          <Card className="lg:col-span-2 border border-border bg-card shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-500">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-foreground">
                      {activeCompany.legalName}
                    </CardTitle>
                    {activeCompany.commercialName && (
                      <CardDescription className="text-xs text-muted-foreground">
                        {activeCompany.commercialName}
                      </CardDescription>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <AirtableBadge variant={activeCompany.isActive ? 'emerald' : 'rose'} dot={true}>
                    {activeCompany.isActive
                      ? t('admin.activeEntity')
                      : t('admin.inactiveEntity')}
                  </AirtableBadge>
                  <span className="font-mono text-[11px] rounded bg-secondary border border-border px-2 py-0.5 text-muted-foreground">
                    {activeCompany.code}
                  </span>
                  {canEditCompany && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void navigate({ to: '/lookups/organization/company' })}
                      className="h-7 text-xs border-border hover:border-primary/50 hover:text-primary-text dark:hover:text-primary-text gap-1.5 font-medium ms-1"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{t('admin.editCompany')}</span>
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 font-mono text-xs">
                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.taxNumber')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.taxNumber || '—'}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.registrationNumber')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.registrationNumber || '—'}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.countryCurrency')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.country?.name || t('admin.fallbacks.country')} (
                    {activeCompany.defaultCurrency?.code || t('admin.fallbacks.currency')})
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.officialEmail')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.email || '—'}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.phoneContact')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.phone || '—'}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.branchesCount')}
                  </span>
                  <span className="text-amber-600 dark:text-amber-400 font-bold block mt-0.5">
                    {formatLocaleNumber(activeCompany.branchesCount, i18nHook.language)}{' '}
                    {t('admin.operatingFacilities')}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Company Business Activities Card */}
          <Card className="border border-border bg-card shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-sky-500/10 text-sky-500">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-bold text-foreground">
                    {t('admin.businessActivities')}
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">
                    {t('admin.businessActivitiesDesc')}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {activeCompany.businessActivities && activeCompany.businessActivities.length > 0 ? (
                <div className="space-y-2">
                  {activeCompany.businessActivities.map((act) => (
                    <div
                      key={String(act.businessActivityId)}
                      className={`flex items-start justify-between p-2 rounded-lg border transition-all ${
                        act.isPrimary
                          ? 'border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-border bg-surface-subtle/50'
                      }`}
                    >
                      <div className="space-y-0.5 pe-2">
                        <div className="flex items-center gap-1.5">
                          {act.isPrimary && (
                            <Star className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-foreground">
                            {act.businessActivity?.name ?? '—'}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground block">
                          {t('admin.fallbacks.codeLabel')} {act.businessActivity?.code ?? '—'}
                        </span>
                        {act.businessActivity?.description && (
                          <p className="text-[11px] text-muted-foreground line-clamp-1">
                            {act.businessActivity.description}
                          </p>
                        )}
                      </div>

                      <AirtableBadge
                        variant={act.isPrimary ? 'amber' : 'teal'}
                        className="shrink-0 text-[10px]"
                      >
                        {act.isPrimary ? t('admin.primaryActivity') : t('admin.secondaryActivity')}
                      </AirtableBadge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  {t('admin.noBusinessActivities')}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Related Users / Employees Section */}
      <Card className="border border-border bg-card shadow-xs">
        <CardHeader className="pb-3 border-b border-border">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-purple-500/10 text-purple-500">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                  {t('admin.companyUsers')}
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    {formatLocaleNumber(totalUsers, i18nHook.language)} {t('admin.members')}
                  </span>
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  {t('admin.companyUsersDesc')}
                </CardDescription>
              </div>
            </div>

            {/* Filtering Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative w-full sm:w-56">
                <Search className="absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder={t('admin.searchStaff')}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="h-8 ps-8 text-xs border-border bg-surface-subtle"
                />
              </div>

              {/* Status filter dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs border-border bg-surface-subtle text-muted-foreground"
                  >
                    <span>
                      {t('admin.status')}: {getStatusLabel(statusFilter)}
                    </span>
                    <ChevronDown className="ms-1 h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 border-border bg-card">
                  {EMPLOYEE_STATUS_FILTER_OPTIONS.map((statusOption) => (
                    <DropdownMenuItem
                      key={statusOption}
                      onClick={() => {
                        setStatusFilter(statusOption)
                        setPage(1)
                      }}
                    >
                      {getStatusLabel(statusOption)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Branch filter dropdown */}
              {branches.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs border-border bg-surface-subtle text-muted-foreground max-w-[160px] truncate"
                    >
                      <span className="truncate">
                        {t('admin.primaryBranch')}:{' '}
                        {branchFilter === 'ALL'
                          ? t('admin.allBranches')
                          : branches.find((b) => b.id === branchFilter)?.name || branchFilter}
                      </span>
                      <ChevronDown className="ms-1 h-3 w-3 opacity-60 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 border-border bg-card">
                    <DropdownMenuItem
                      onClick={() => {
                        setBranchFilter('ALL')
                        setPage(1)
                      }}
                    >
                      {t('admin.allBranches')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {branches.map((br) => (
                      <DropdownMenuItem
                        key={br.id}
                        onClick={() => {
                          setBranchFilter(br.id)
                          setPage(1)
                        }}
                        className="truncate text-xs"
                      >
                        {br.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-surface-subtle/75">
                <TableRow className="border-border">
                  <TableHead className="text-xs font-semibold text-muted-foreground w-64">
                    {t('admin.staffMember')}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">
                    {t('admin.badgeId')}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">
                    {t('admin.roleJobTitle')}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">
                    {t('admin.primaryBranch')}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">
                    {t('admin.authIdentity')}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground">
                    {t('admin.status')}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-muted-foreground text-end pe-4">
                    {t('admin.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isUsersLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-amber-500" />
                      {t('admin.loadingUsers')}
                    </TableCell>
                  </TableRow>
                ) : usersList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                      <Users className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      {t('admin.noUsers')}
                    </TableCell>
                  </TableRow>
                ) : (
                  usersList.map((emp) => (
                    <TableRow
                      key={emp.id}
                      className="border-border hover:bg-secondary/70 transition-colors"
                    >
                      {/* Name & Avatar */}
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 border border-amber-500/20">
                            <AvatarFallback className="bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-[11px] font-mono">
                              {emp.firstName?.[0] || emp.email?.[0]?.toUpperCase() || '—'}
                              {emp.lastName?.[0] || ''}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-foreground leading-tight">
                              {emp.fullName}
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground">{emp.email}</p>
                          </div>
                        </div>
                      </TableCell>

                      {/* Badge Number */}
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {emp.employeeNumber}
                      </TableCell>

                      {/* Job Title & Roles */}
                      <TableCell className="py-2.5">
                        <div className="space-y-1">
                          <p className="text-xs text-slate-800 dark:text-slate-200 font-medium">
                            {emp.jobTitle || t('admin.fallbacks.corporateEmployee')}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {emp.roles && emp.roles.length > 0 ? (
                              emp.roles.map((r) => (
                                <span
                                  key={String(r.id)}
                                  className="inline-block rounded bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.2 text-[9px] font-mono text-purple-600 dark:text-purple-400"
                                >
                                  {r.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-muted-foreground italic">
                                {t('employees.detail.noRoles')}
                              </span>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      {/* Primary Branch & Department */}
                      <TableCell className="text-xs">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {emp.primaryBranchName}
                        </p>
                        {emp.departmentName && (
                          <p className="text-[10px] text-muted-foreground">
                            {t('admin.deptLabel')} {emp.departmentName}
                          </p>
                        )}
                      </TableCell>

                      {/* Auth Link Status */}
                      <TableCell>
                        {emp.isAuthLinked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {t('admin.supabaseLinked')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                            <Clock className="h-3.5 w-3.5" />
                            {t('admin.pendingLink')}
                          </span>
                        )}
                      </TableCell>

                      {/* Status */}
                      <TableCell>{renderStatusBadge(emp.status)}</TableCell>

                      {/* Actions */}
                      <TableCell className="text-end pe-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewUserDetails(emp)}
                          className="h-7 px-2 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 gap-1 font-medium"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t('admin.details')}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-border bg-surface-subtle/50 text-xs">
            <div className="flex items-center gap-2 text-muted-foreground font-mono text-[11px]">
              <span>
                {t('admin.showing')}{' '}
                {formatLocaleNumber(
                  totalUsers === 0 ? 0 : (page - 1) * pageSize + 1,
                  i18nHook.language,
                )}{' '}
                {t('admin.to')}{' '}
                {formatLocaleNumber(Math.min(page * pageSize, totalUsers), i18nHook.language)}{' '}
                {t('admin.of')} {formatLocaleNumber(totalUsers, i18nHook.language)}{' '}
                {t('admin.employeesSuffix')}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Page size selector */}
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>{t('admin.rows')}</span>
                <select
                  aria-label={t('admin.pagination.rowsPerPage')}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                  }}
                  className="h-7 rounded border border-border bg-card px-2 text-xs font-mono text-muted-foreground outline-none"
                >
                  <option value={10}>{formatLocaleNumber(10, i18nHook.language)}</option>
                  <option value={25}>{formatLocaleNumber(25, i18nHook.language)}</option>
                  <option value={50}>{formatLocaleNumber(50, i18nHook.language)}</option>
                </select>
              </div>

              {/* Prev / Next buttons */}
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page <= 1}
                  aria-label={t('admin.pagination.previousPage')}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 w-7 border-border"
                >
                  <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                </Button>
                <span className="font-mono text-xs px-2 text-muted-foreground">
                  {formatLocaleNumber(page, i18nHook.language)} /{' '}
                  {formatLocaleNumber(totalPages, i18nHook.language)}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page >= totalPages}
                  aria-label={t('admin.pagination.nextPage')}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 w-7 border-border"
                >
                  <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Employee Full Profile Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-xl border-border bg-card">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10 border border-amber-500/30">
                <AvatarFallback className="bg-amber-500/10 text-amber-500 font-bold font-mono">
                  {selectedUser?.firstName?.[0] ||
                    selectedUser?.email?.[0]?.toUpperCase() ||
                    '—'}
                  {selectedUser?.lastName?.[0] || ''}
                </AvatarFallback>
              </Avatar>
              <div>
                <DialogTitle className="text-base font-bold text-foreground">
                  {selectedUser?.fullName}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-mono">
                  {selectedUser?.employeeNumber} &bull; {selectedUser?.email}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {selectedUser && (
            <div className="space-y-4 pt-2">
              {/* Primary Attributes */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono text-xs">
                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.status')}
                  </span>
                  <div className="mt-1">{renderStatusBadge(selectedUser.status)}</div>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('employees.detail.jobTitle')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.jobTitle || t('admin.fallbacks.corporateEmployee')}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.primaryBranch')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.primaryBranchName}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.deptLabel')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.departmentName || t('admin.fallbacks.generalStaff')}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('employees.detail.phone')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.phone || '—'}
                  </span>
                </div>

                <div className="rounded border border-border bg-surface-subtle/50 p-2.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t('admin.authIdentity')}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.isAuthLinked
                      ? t('admin.supabaseLinked')
                      : t('admin.pendingLink')}
                  </span>
                </div>
              </div>

              {/* Security & Roles */}
              <div className="rounded-lg border border-border p-3 space-y-2">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-purple-400" />
                  {t('admin.assignedSecurityRoles')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedUser.roles && selectedUser.roles.length > 0 ? (
                    selectedUser.roles.map((r) => (
                      <span
                        key={String(r.id)}
                        className="inline-flex items-center gap-1 rounded bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 text-xs font-mono font-medium text-purple-600 dark:text-purple-300"
                      >
                        {r.name}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground italic">
                      {t('admin.noRolesAssigned')}
                    </span>
                  )}
                </div>
              </div>

              {/* Technical Identity Metadata */}
              <div className="rounded-lg border border-border bg-surface-subtle/50 p-3 space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{t('admin.authUuid')}</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {selectedUser.authUserId || t('admin.fallbacks.none')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{t('admin.joinedDate')}</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {formatDate(selectedUser.joinedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{t('admin.profileCreated')}</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {formatDate(selectedUser.createdAt)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

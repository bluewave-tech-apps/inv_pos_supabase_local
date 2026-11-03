import React, { useState, useEffect, useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Building2,
  Users,
  Briefcase,
  ShieldCheck,
  Search,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  CheckCircle2,
  Clock,
  Ban,
  Star,
  ChevronDown,
  Plus,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import AirtableBadge from "@/components/design-system/AirtableBadge";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { useAuthorization } from "@/modules/rbac/hooks/useAuthorization";
import { requirePermission } from "@/modules/rbac/utils/route-guards";
import {
  listCompaniesServerFn,
  getCompanyRelatedUsersServerFn,
  listBranchesServerFn,
} from "@/modules/organization/api/organization.server";
import { CreateCompanyDialog } from "@/components/admin/CreateCompanyDialog";

export const Route = createFileRoute("/admin/")({
  beforeLoad: async () => {
    await requirePermission("organization.company.view", "/admin");
  },
  component: AdminDashboardPage,
});

function AdminDashboardPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, isHydrated, isLoading: isAuthLoading } = useAuth();

  // Route protection: redirect to login if unauthenticated
  useEffect(() => {
    if (isHydrated && !isAuthLoading && !isAuthenticated) {
      navigate({ to: "/auth/login" });
    }
  }, [isHydrated, isAuthLoading, isAuthenticated, navigate]);

  // Company selection state
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");

  // RBAC & Authorization
  const { profile, hasPermission } = useAuthorization();
  const isSuperAdmin =
    profile?.effectivePermissions?.includes("*") ||
    profile?.effectivePermissions?.includes("system.super_admin") ||
    (profile?.roles || []).some((r) => r.roleKey === "super_admin");

  const canCreateCompany =
    isSuperAdmin || hasPermission("organization.company.create");

  // Create company dialog & feedback
  const [isCreateCompanyOpen, setIsCreateCompanyOpen] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const handleCompanyCreated = (newCompany: any) => {
    refetchCompanies();
    if (newCompany?.id) {
      setSelectedCompanyId(newCompany.id);
      setPage(1);
      setBranchFilter("ALL");
    }
    setSuccessBanner(
      `Successfully registered enterprise company "${newCompany.legalName}" (${newCompany.code}).`,
    );
    setTimeout(() => setSuccessBanner(null), 6000);
  };

  // Table filter and pagination state
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Details dialog state
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState<boolean>(false);

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // 1. Fetch all companies
  const {
    data: companies = [],
    isRefetching: isCompaniesRefetching,
    refetch: refetchCompanies,
  } = useQuery({
    queryKey: ["admin", "companies"],
    queryFn: async () => {
      const res = await listCompaniesServerFn();
      return res as any[];
    },
    enabled: isAuthenticated,
  });

  // Set default selected company once loaded
  useEffect(() => {
    if (companies.length > 0 && !selectedCompanyId) {
      setSelectedCompanyId(companies[0].id);
    }
  }, [companies, selectedCompanyId]);

  const activeCompany = useMemo(() => {
    return (
      companies.find((c) => c.id === selectedCompanyId) || companies[0] || null
    );
  }, [companies, selectedCompanyId]);

  // 2. Fetch branches for selected company
  const { data: branches = [] } = useQuery({
    queryKey: ["admin", "branches", selectedCompanyId],
    queryFn: async () => {
      if (!selectedCompanyId) return [];
      const res = await listBranchesServerFn({ data: selectedCompanyId });
      return res as any[];
    },
    enabled: !!selectedCompanyId && isAuthenticated,
  });

  // 3. Fetch related users for selected company with filters and pagination
  const {
    data: usersData,
    isLoading: isUsersLoading,
    isRefetching: isUsersRefetching,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: [
      "admin",
      "company-users",
      selectedCompanyId,
      debouncedSearch,
      statusFilter,
      branchFilter,
      page,
      pageSize,
    ],
    queryFn: async () => {
      if (!selectedCompanyId)
        return {
          users: [],
          total: 0,
          limit: pageSize,
          offset: 0,
          page: 1,
          totalPages: 1,
        };
      const res = await getCompanyRelatedUsersServerFn({
        data: {
          companyId: selectedCompanyId,
          search: debouncedSearch || undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          branchId: branchFilter !== "ALL" ? branchFilter : undefined,
          limit: pageSize,
          offset: (page - 1) * pageSize,
        },
      });
      return res;
    },
    enabled: !!selectedCompanyId && isAuthenticated,
  });

  const usersList = usersData?.users || [];
  const totalUsers = usersData?.total || 0;
  const totalPages = usersData?.totalPages || 1;

  const handleRefreshAll = () => {
    refetchCompanies();
    refetchUsers();
  };

  const handleViewUserDetails = (user: any) => {
    setSelectedUser(user);
    setIsDetailsOpen(true);
  };

  // Locale-aware date formatter
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "—";
    try {
      const locale = i18n.language.startsWith("ar") ? "ar-EG" : "en-US";
      return new Date(dateStr).toLocaleDateString(locale);
    } catch {
      return dateStr;
    }
  };

  // Helper: Status badge
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" />
            {t("common.status.active")}
          </span>
        );
      case "INVITED":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" />
            {t("common.status.invited")}
          </span>
        );
      case "DRAFT":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 border border-slate-500/20">
            {t("admin.draftOnly")}
          </span>
        );
      case "SUSPENDED":
      case "DEACTIVATED":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <Ban className="h-3 w-3" />
            {status === "SUSPENDED"
              ? t("common.status.suspended")
              : t("common.status.terminated")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300">
            {status}
          </span>
        );
    }
  };

  if (!isHydrated || isAuthLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <RefreshCw className="h-6 w-6 animate-spin text-amber-500" />
        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
          {t("admin.authenticating")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header with Company Switcher & Telemetry */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t("admin.enterpriseTitle")}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t("admin.enterpriseSubtitle")}
              </p>
            </div>
          </div>
        </div>

        {/* Company Switcher and Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Create Company Action (Restricted to super_admin or organization.company.create) */}
          {canCreateCompany && (
            <Button
              onClick={() => setIsCreateCompanyOpen(true)}
              className="h-9 gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>New Company</span>
            </Button>
          )}

          {/* Company Selector Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="h-9 gap-2 border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-amber-500/50"
              >
                <Building2 className="h-3.5 w-3.5 text-amber-500" />
                <span className="max-w-[200px] truncate">
                  {activeCompany?.legalName || t("admin.selectCompany")}
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-72 border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622]"
            >
              <DropdownMenuLabel className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t("admin.selectActiveCompany")}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {companies.map((comp) => (
                <DropdownMenuItem
                  key={comp.id}
                  onClick={() => {
                    setSelectedCompanyId(comp.id);
                    setPage(1);
                    setBranchFilter("ALL");
                  }}
                  className="flex flex-col items-start gap-0.5 cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                      {comp.legalName}
                    </span>
                    {comp.id === activeCompany?.id && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    <span>{comp.code}</span>
                    <span>&bull;</span>
                    <span>
                      {comp.branchesCount} {t("admin.branchCountSuffix")}
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Refresh Action */}
          <Button
            variant="ghost"
            size="icon"
            onClick={handleRefreshAll}
            disabled={isCompaniesRefetching || isUsersRefetching}
            className="h-9 w-9 text-slate-500 dark:text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-[#1a2334]"
            title={t("common.actions.refresh")}
          >
            <RefreshCw
              className={`h-4 w-4 ${isCompaniesRefetching || isUsersRefetching ? "animate-spin text-amber-500" : ""}`}
            />
          </Button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="flex items-center justify-between gap-2 p-3 text-xs bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 rounded-lg shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium">{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 text-sm px-1.5 leading-none"
          >
            &times;
          </button>
        </div>
      )}

      {/* Selected Company Overview & Business Activities */}
      {activeCompany && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Company Details Card */}
          <Card className="lg:col-span-2 border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-500">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-bold text-slate-900 dark:text-white">
                      {activeCompany.legalName}
                    </CardTitle>
                    {activeCompany.commercialName && (
                      <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                        {activeCompany.commercialName}
                      </CardDescription>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <AirtableBadge
                    variant={activeCompany.isActive ? "emerald" : "rose"}
                    dot={true}
                  >
                    {activeCompany.isActive
                      ? t("admin.activeEntity")
                      : t("admin.inactiveEntity")}
                  </AirtableBadge>
                  <span className="font-mono text-[11px] rounded bg-slate-100 dark:bg-[#0b0e14] border border-slate-200 dark:border-[#222d42] px-2 py-0.5 text-slate-600 dark:text-slate-300">
                    {activeCompany.code}
                  </span>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 font-mono text-xs">
                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.taxNumber")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.taxNumber || "—"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.registrationNumber")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.registrationNumber || "—"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.countryCurrency")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.country?.name || "Country"} (
                    {activeCompany.defaultCurrency?.code || "CUR"})
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.officialEmail")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.email || "—"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.phoneContact")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold truncate block mt-0.5">
                    {activeCompany.phone || "—"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.branchesCount")}
                  </span>
                  <span className="text-amber-600 dark:text-amber-400 font-bold block mt-0.5">
                    {activeCompany.branchesCount}{" "}
                    {t("admin.operatingFacilities")}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Company Business Activities Card */}
          <Card className="border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-sky-500/10 text-sky-500">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-sm font-bold text-slate-900 dark:text-white">
                    {t("admin.businessActivities")}
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                    {t("admin.businessActivitiesDesc")}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {activeCompany.businessActivities &&
              activeCompany.businessActivities.length > 0 ? (
                <div className="space-y-2">
                  {activeCompany.businessActivities.map((act: any) => (
                    <div
                      key={act.businessActivityId}
                      className={`flex items-start justify-between p-2 rounded-lg border transition-all ${
                        act.isPrimary
                          ? "border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20"
                          : "border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/40"
                      }`}
                    >
                      <div className="space-y-0.5 pr-2">
                        <div className="flex items-center gap-1.5">
                          {act.isPrimary && (
                            <Star className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {act.businessActivity.name}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 block">
                          CODE: {act.businessActivity.code}
                        </span>
                        {act.businessActivity.description && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1">
                            {act.businessActivity.description}
                          </p>
                        )}
                      </div>

                      <AirtableBadge
                        variant={act.isPrimary ? "amber" : "teal"}
                        className="shrink-0 text-[10px]"
                      >
                        {act.isPrimary
                          ? t("admin.primaryActivity")
                          : t("admin.secondaryActivity")}
                      </AirtableBadge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 dark:border-[#222d42] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t("admin.noBusinessActivities")}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Related Users / Employees Section */}
      <Card className="border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-200 dark:border-[#222d42]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-purple-500/10 text-purple-500">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {t("admin.companyUsers")}
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    {totalUsers} {t("admin.members")}
                  </span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  {t("admin.companyUsersDesc")}
                </CardDescription>
              </div>
            </div>

            {/* Filtering Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  placeholder={t("admin.searchStaff")}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="h-8 pl-8 text-xs border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14]"
                />
              </div>

              {/* Status filter dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14] text-slate-700 dark:text-slate-300"
                  >
                    <span>
                      {t("admin.status")}:{" "}
                      {statusFilter === "ALL"
                        ? t("admin.allStatuses")
                        : statusFilter}
                    </span>
                    <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-36 border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622]"
                >
                  <DropdownMenuItem
                    onClick={() => {
                      setStatusFilter("ALL");
                      setPage(1);
                    }}
                  >
                    {t("admin.allStatuses")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setStatusFilter("ACTIVE");
                      setPage(1);
                    }}
                  >
                    {t("admin.activeOnly")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setStatusFilter("INVITED");
                      setPage(1);
                    }}
                  >
                    {t("admin.invitedOnly")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setStatusFilter("DRAFT");
                      setPage(1);
                    }}
                  >
                    {t("admin.draftOnly")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setStatusFilter("SUSPENDED");
                      setPage(1);
                    }}
                  >
                    {t("admin.suspendedOnly")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Branch filter dropdown */}
              {branches.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14] text-slate-700 dark:text-slate-300 max-w-[160px] truncate"
                    >
                      <span className="truncate">
                        {t("admin.primaryBranch")}:{" "}
                        {branchFilter === "ALL"
                          ? t("admin.allBranches")
                          : branches.find((b: any) => b.id === branchFilter)
                              ?.name || branchFilter}
                      </span>
                      <ChevronDown className="ml-1 h-3 w-3 opacity-60 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-48 border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622]"
                  >
                    <DropdownMenuItem
                      onClick={() => {
                        setBranchFilter("ALL");
                        setPage(1);
                      }}
                    >
                      {t("admin.allBranches")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {branches.map((br: any) => (
                      <DropdownMenuItem
                        key={br.id}
                        onClick={() => {
                          setBranchFilter(br.id);
                          setPage(1);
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
              <TableHeader className="bg-slate-50/75 dark:bg-[#0c1017]">
                <TableRow className="border-slate-200 dark:border-[#1e2638]">
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300 w-64">
                    {t("admin.staffMember")}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t("admin.badgeId")}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t("admin.roleJobTitle")}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t("admin.primaryBranch")}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t("admin.authIdentity")}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t("admin.status")}
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300 text-right pr-4">
                    {t("admin.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isUsersLoading ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-32 text-center text-xs text-slate-500"
                    >
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-amber-500" />
                      {t("admin.loadingUsers")}
                    </TableCell>
                  </TableRow>
                ) : usersList.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-32 text-center text-xs text-slate-500"
                    >
                      <Users className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      {t("admin.noUsers")}
                    </TableCell>
                  </TableRow>
                ) : (
                  usersList.map((emp: any) => (
                    <TableRow
                      key={emp.id}
                      className="border-slate-100 dark:border-[#1e2638] hover:bg-slate-50/50 dark:hover:bg-[#141b29] transition-colors"
                    >
                      {/* Name & Avatar */}
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 border border-amber-500/20">
                            <AvatarFallback className="bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-[11px] font-mono">
                              {emp.firstName?.[0] || "U"}
                              {emp.lastName?.[0] || ""}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                              {emp.fullName}
                            </p>
                            <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {emp.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      {/* Badge Number */}
                      <TableCell className="font-mono text-xs text-slate-700 dark:text-slate-300">
                        {emp.employeeNumber}
                      </TableCell>

                      {/* Job Title & Roles */}
                      <TableCell className="py-2.5">
                        <div className="space-y-1">
                          <p className="text-xs text-slate-800 dark:text-slate-200 font-medium">
                            {emp.jobTitle || "Corporate Employee"}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {emp.roles && emp.roles.length > 0 ? (
                              emp.roles.map((r: any) => (
                                <span
                                  key={r.id}
                                  className="inline-block rounded bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.2 text-[9px] font-mono text-purple-600 dark:text-purple-400"
                                >
                                  {r.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">
                                {t("employees.detail.noRoles")}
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
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t("admin.deptLabel")} {emp.departmentName}
                          </p>
                        )}
                      </TableCell>

                      {/* Auth Link Status */}
                      <TableCell>
                        {emp.isAuthLinked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {t("admin.supabaseLinked")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                            <Clock className="h-3.5 w-3.5" />
                            {t("admin.pendingLink")}
                          </span>
                        )}
                      </TableCell>

                      {/* Status */}
                      <TableCell>{renderStatusBadge(emp.status)}</TableCell>

                      {/* Actions */}
                      <TableCell className="text-right pr-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewUserDetails(emp)}
                          className="h-7 px-2 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 gap-1 font-medium"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t("admin.details")}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0c1017]/50 text-xs">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
              <span>
                {t("admin.showing")}{" "}
                {totalUsers === 0 ? 0 : (page - 1) * pageSize + 1}{" "}
                {t("admin.to")} {Math.min(page * pageSize, totalUsers)}{" "}
                {t("admin.of")} {totalUsers} {t("admin.employeesSuffix")}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Page size selector */}
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{t("admin.rows")}</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-7 rounded border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] px-2 text-xs font-mono text-slate-700 dark:text-slate-300 outline-none"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>

              {/* Prev / Next buttons */}
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 w-7 border-slate-200 dark:border-[#222d42]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="font-mono text-xs px-2 text-slate-700 dark:text-slate-300">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 w-7 border-slate-200 dark:border-[#222d42]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Employee Full Profile Details Dialog */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-xl border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#0f1420]">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10 border border-amber-500/30">
                <AvatarFallback className="bg-amber-500/10 text-amber-500 font-bold font-mono">
                  {selectedUser?.firstName?.[0] || "U"}
                  {selectedUser?.lastName?.[0] || ""}
                </AvatarFallback>
              </Avatar>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {selectedUser?.fullName}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {selectedUser?.employeeNumber} &bull; {selectedUser?.email}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {selectedUser && (
            <div className="space-y-4 pt-2">
              {/* Primary Attributes */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono text-xs">
                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.status")}
                  </span>
                  <div className="mt-1">
                    {renderStatusBadge(selectedUser.status)}
                  </div>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("employees.detail.jobTitle")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.jobTitle || "Corporate Employee"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.primaryBranch")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.primaryBranchName}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.deptLabel")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.departmentName || "General Staff"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("employees.detail.phone")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.phone || "—"}
                  </span>
                </div>

                <div className="rounded border border-slate-100 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/50 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    {t("admin.authIdentity")}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold block mt-1 truncate">
                    {selectedUser.isAuthLinked
                      ? t("admin.supabaseLinked")
                      : t("admin.pendingLink")}
                  </span>
                </div>
              </div>

              {/* Security & Roles */}
              <div className="rounded-lg border border-slate-200 dark:border-[#1e2638] p-3 space-y-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-purple-400" />
                  {t("admin.assignedSecurityRoles")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedUser.roles && selectedUser.roles.length > 0 ? (
                    selectedUser.roles.map((r: any) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1 rounded bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 text-xs font-mono font-medium text-purple-600 dark:text-purple-300"
                      >
                        {r.name}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400 italic">
                      {t("admin.noRolesAssigned")}
                    </span>
                  )}
                </div>
              </div>

              {/* Technical Identity Metadata */}
              <div className="rounded-lg border border-slate-200 dark:border-[#1e2638] bg-slate-50/50 dark:bg-[#0b0e14]/60 p-3 space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>{t("admin.authUuid")}</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {selectedUser.authUserId || "None"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>{t("admin.joinedDate")}</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {formatDate(selectedUser.joinedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>{t("admin.profileCreated")}</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {formatDate(selectedUser.createdAt)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Create Company Dialog */}
      <CreateCompanyDialog
        open={isCreateCompanyOpen}
        onOpenChange={setIsCreateCompanyOpen}
        onSuccess={handleCompanyCreated}
      />
    </div>
  );
}

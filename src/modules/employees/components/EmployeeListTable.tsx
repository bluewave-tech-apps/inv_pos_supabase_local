/**
 * Employee List Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/employees/components/EmployeeListTable
 */

import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Search,
  UserPlus,
  Building2,
  CheckCircle,
  Clock,
  Ban,
  ChevronRight,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { EmployeeListItem } from '../types/employee.types'

interface EmployeeListTableProps {
  employees: EmployeeListItem[]
  isLoading?: boolean
  onSearchChange?: (query: string) => void
  onStatusFilterChange?: (status: string) => void
  onOpenInviteModal?: () => void
}

export function EmployeeListTable({
  employees,
  isLoading,
  onSearchChange,
  onOpenInviteModal,
}: EmployeeListTableProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value)
    onSearchChange?.(e.target.value)
  }

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
            <CheckCircle className="h-3 w-3" />
            {t('common.status.active')}
          </span>
        )
      case 'INVITED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" />
            {t('common.status.invited')}
          </span>
        )
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/10 px-2 py-0.5 text-[11px] font-medium text-muted-foreground border border-slate-500/20">
            {t('admin.draftOnly')}
          </span>
        )
      case 'DEACTIVATED':
      case 'SUSPENDED':
      case 'BLOCKED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-400 border border-red-500/20">
            <Ban className="h-3 w-3" />
            {status === 'BLOCKED'
              ? t('common.status.blocked', 'Blocked')
              : status === 'SUSPENDED'
                ? t('common.status.suspended')
                : t('common.status.terminated')}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-slate-700 px-2 py-0.5 text-[11px] text-foreground/85">
            {status}
          </span>
        )
    }
  }

  return (
    <div className="space-y-4">
      {/* Search and Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder={t('employees.searchPlaceholder')}
            value={search}
            onChange={handleSearch}
            className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
          />
        </div>

        <div className="flex items-center gap-2">
          {onOpenInviteModal ? (
            <Button
              type="button"
              onClick={onOpenInviteModal}
              className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5"
            >
              <UserPlus className="h-4 w-4" />
              {t('employees.inviteButton')}
            </Button>
          ) : (
            <Link to={'/employees/invite' as any}>
              <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5">
                <UserPlus className="h-4 w-4" />
                {t('employees.inviteButton')}
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Employees Table */}
      <div className="rounded-lg border border-border bg-card overflow-hidden shadow-xl">
        <Table>
          <TableHeader className="bg-card/80 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('employees.table.colEmployee')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('admin.badgeId')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('employees.table.colRoleBranch')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('employees.table.colStatus')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('employees.table.colAuth')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('employees.detail.tabRoles')}
              </TableHead>
              <TableHead className="text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('employees.table.colActions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground text-sm">
                  {isLoading ? t('common.actions.loading') : t('employees.table.empty')}
                </TableCell>
              </TableRow>
            ) : (
              employees.map((emp) => (
                <TableRow
                  key={emp.id}
                  className="border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  <TableCell className="py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-amber-400 font-bold text-xs border border-border">
                        {emp.firstName[0]}
                        {emp.lastName[0]}
                      </div>
                      <div>
                        <div className="font-medium text-foreground text-sm">{emp.fullName}</div>
                        <div className="text-xs text-muted-foreground">{emp.email}</div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="font-mono text-xs text-foreground/85">
                    {emp.employeeNumber}
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1.5 text-xs text-foreground/85">
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span>{emp.primaryBranchName || t('employees.table.unassignedBranch')}</span>
                    </div>
                    {emp.departmentName && (
                      <div className="text-[11px] text-muted-foreground pl-5">{emp.departmentName}</div>
                    )}
                  </TableCell>

                  <TableCell>{renderStatusBadge(emp.status)}</TableCell>

                  <TableCell>
                    {emp.isAuthLinked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                        <CheckCircle className="h-3 w-3" />
                        {t('employees.table.linkedAuth')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        {t('employees.table.noAuth')}
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                      {emp.activeRoleNames.length > 0 ? (
                        emp.activeRoleNames.slice(0, 2).map((role) => (
                          <span
                            key={role}
                            className="inline-block rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-400"
                          >
                            {role}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-muted-foreground italic">
                          {t('employees.detail.noRoles')}
                        </span>
                      )}
                      {emp.activeRoleNames.length > 2 && (
                        <span className="text-[10px] text-muted-foreground">
                          +{emp.activeRoleNames.length - 2}
                        </span>
                      )}
                    </div>
                  </TableCell>

                  <TableCell className="text-right">
                    <Link to={`/employees/${emp.id}` as any}>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs text-foreground/85 hover:text-white hover:bg-secondary/80"
                      >
                        {t('employees.actions.viewProfile')}
                        <ChevronRight className="ml-1 h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

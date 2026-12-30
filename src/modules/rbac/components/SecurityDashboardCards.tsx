/**
 * Security Dashboard Summary KPI Cards & Quick Actions
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/SecurityDashboardCards
 */

import React from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Shield,
  Users,
  Key,
  Globe,
  Building,
  Warehouse,
  ShieldAlert,
  FileCheck2,
  History,
  Grid,
  ArrowRight,
  Lock,
  CheckCircle2,
  Sparkles,
} from 'lucide-react'
import type { SecurityDashboardMetrics } from '../api/dashboard.server'

interface SecurityDashboardCardsProps {
  metrics: SecurityDashboardMetrics
}

export function SecurityDashboardCards({ metrics }: SecurityDashboardCardsProps) {
  const { t } = useTranslation()
  const cards = [
    {
      title: t('employees.directoryTitle'),
      icon: Users,
      color: 'amber',
      mainValue: `${metrics.linkedAuthEmployees} / ${metrics.totalEmployees}`,
      mainLabel: `${t('employees.table.linkedAuth')} / ${t('employees.totalEmployees')}`,
      subtext: `${metrics.activeEmployees} ${t('employees.activeStaff')}`,
      link: '/employees' as const,
      linkText: t('employees.directoryTitle'),
    },
    {
      title: t('security.matrix.title'),
      icon: Shield,
      color: 'blue',
      mainValue: metrics.totalRoles,
      mainLabel: t('security.roles.title'),
      subtext: `${metrics.businessRoles} ${t('security.roles.customRole')}, ${metrics.systemRoles} ${t('security.roles.systemRole')}`,
      link: '/settings/security/role-matrix' as const,
      linkText: t('security.permissionMatrixBtn'),
    },
    {
      title: t('security.assignments.title'),
      icon: Globe,
      color: 'purple',
      mainValue: metrics.activeAssignments,
      mainLabel: t('security.assignments.title'),
      subtext: `${metrics.companyScopedAssignments} Org-wide, ${metrics.branchScopedAssignments} Branch`,
      link: '/settings/security/assignments' as const,
      linkText: t('security.assignments.assignRole'),
    },
    {
      title: t('security.overrides.title'),
      icon: ShieldAlert,
      color: 'rose',
      mainValue: metrics.activeOverrides,
      mainLabel: t('security.overrides.title'),
      subtext: `${metrics.denyOverrides} ${t('security.overrides.deny')}, ${metrics.grantOverrides} ${t('security.overrides.grant')}`,
      link: '/settings/security/overrides' as const,
      linkText: t('security.overrides.title'),
    },
    {
      title: t('security.approvalPolicies.title'),
      icon: FileCheck2,
      color: 'emerald',
      mainValue: metrics.activeApprovalPolicies,
      mainLabel: t('security.approvalPolicies.title'),
      subtext: t('security.approvalPolicies.subtitle'),
      link: '/settings/security/approval-policies' as const,
      linkText: t('security.approvalPolicies.title'),
    },
    {
      title: t('security.audit.title'),
      icon: History,
      color: 'cyan',
      mainValue: metrics.auditEventsLast24Hours,
      mainLabel: t('security.audit.title'),
      subtext: `${metrics.totalAuditEvents} ${t('common.table.records')}`,
      link: '/settings/security/audit-logs' as const,
      linkText: t('security.metrics.fullAuditLog'),
    },
  ]

  const quickLinks = [
    {
      title: 'Interactive Permission Matrix',
      desc: 'Bulk view and edit module permissions across all 17 roles',
      to: '/settings/security/role-matrix' as const,
      icon: Grid,
      badge: 'Interactive',
    },
    {
      title: 'Scoped Role Assignments',
      desc: 'Assign staff roles with Branch and Warehouse boundaries',
      to: '/settings/security/assignments' as const,
      icon: Globe,
      badge: 'Scoping',
    },
    {
      title: 'Strict User Overrides',
      desc: 'Configure exceptional GRANT and strict DENY rules',
      to: '/settings/security/overrides' as const,
      icon: ShieldAlert,
      badge: 'DENY Wins',
    },
    {
      title: 'Document Approval Governance',
      desc: 'Multi-signature thresholds and anti-self-approval rules',
      to: '/settings/security/approval-policies' as const,
      icon: FileCheck2,
      badge: 'Governance',
    },
    {
      title: 'Role Definitions & Clones',
      desc: 'Manage 12 Business and 5 System role definitions',
      to: '/settings/security/roles' as const,
      icon: Shield,
      badge: '17 Roles',
    },
    {
      title: 'Modules & Screens Registry',
      desc: 'Authoritative registry of 19 modules and 70+ screens',
      to: '/settings/security/modules' as const,
      icon: Lock,
      badge: 'Registry',
    },
    {
      title: 'Granular Permissions Catalog',
      desc: 'Query 73+ module.resource.action granular permissions',
      to: '/settings/security/permissions' as const,
      icon: Key,
      badge: 'Catalog',
    },
    {
      title: 'Security Audit Log Viewer',
      desc: 'Inspect chronological actor identities and JSON payloads',
      to: '/settings/security/audit-logs' as const,
      icon: History,
      badge: 'Immutable',
    },
  ]

  return (
    <div className="space-y-8">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((card, idx) => {
          const Icon = card.icon
          return (
            <div
              key={idx}
              className="p-5 rounded-[18px] bg-card border border-border flex flex-col justify-between hover:border-border-strong transition-colors"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {card.title}
                  </span>
                  <div className="h-8 w-8 rounded-[10px] bg-accent border border-primary/20 flex items-center justify-center text-primary-text">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>

                <div className="apple-display text-2xl font-semibold text-foreground">
                  {card.mainValue}
                </div>
                <div className="text-xs font-semibold text-muted-foreground mt-0.5">
                  {card.mainLabel}
                </div>

                <div className="text-[11px] text-muted-foreground mt-2">
                  {card.subtext}
                </div>
              </div>

              <div className="pt-4 mt-3 border-t border-border/80">
                <Link
                  to={card.link}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-text hover:underline transition-colors"
                >
                  {card.linkText}
                  <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary-text" />
          <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
            Security Control Portals
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {quickLinks.map((ql, idx) => {
            const Icon = ql.icon
            return (
              <Link
                key={idx}
                to={ql.to}
                className="group p-4 rounded-[18px] bg-card border border-border hover:border-primary/40 hover:bg-surface-subtle transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="h-8 w-8 rounded-[10px] bg-accent text-primary-text border border-primary/20 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-secondary text-muted-foreground group-hover:text-primary-text transition-colors">
                      {ql.badge}
                    </span>
                  </div>

                  <h3 className="font-semibold text-sm text-foreground group-hover:text-primary-text transition-colors">
                    {ql.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    {ql.desc}
                  </p>
                </div>

                <div className="pt-3 mt-2 flex items-center text-xs font-medium text-muted-foreground group-hover:text-primary-text transition-colors">
                  <span>Open portal</span>
                  <ArrowRight className="h-3 w-3 ms-1 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 rtl:rotate-180 transition-transform" />
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}


/**
 * Role Details Tabs Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/RoleDetailsTabs
 */

import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Shield,
  KeyRound,
  Users,
  Lock,
  Building2,
  Calendar,
  ChevronRight,
  ExternalLink,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

interface RoleDetailsData {
  id: string
  key: string
  name: string
  description: string | null
  roleType: string
  isSystemProtected: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
  permissions: Array<{
    id: string
    key: string
    displayName: string
    moduleKey: string
    moduleName: string
    sensitivity: string
  }>
  assignedStaff: Array<{
    assignmentId: string
    employeeId: string
    employeeName: string
    email: string
    branchName: string
    scopeType: string
    effectiveFrom: string
  }>
}

interface RoleDetailsTabsProps {
  role: RoleDetailsData
  onDeactivate?: () => void
}

export function RoleDetailsTabs({ role, onDeactivate }: RoleDetailsTabsProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'permissions' | 'staff'>('overview')

  return (
    <div className="space-y-6">
      {/* Role Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-800 bg-[#0f1420] p-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 font-bold border border-amber-500/30">
            <Shield className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">{role.name}</h2>
              <span className="font-mono text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                {role.key}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                {role.roleType}
              </span>
              {role.isSystemProtected && (
                <span className="flex items-center gap-1 rounded bg-red-500/10 border border-red-500/30 px-2 py-0.5 text-[10px] text-red-400 font-bold">
                  <Lock className="h-3 w-3" />
                  SYSTEM PROTECTED
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-xl">{role.description || 'No description provided.'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to={'/settings/security/role-matrix' as any}>
            <Button className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs">
              Open in Matrix
            </Button>
          </Link>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'overview'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          Overview
        </button>

        <button
          onClick={() => setActiveTab('permissions')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'permissions'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          Granted Permissions ({role.permissions.length})
        </button>

        <button
          onClick={() => setActiveTab('staff')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'staff'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Assigned Staff ({role.assignedStaff.length})
        </button>
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-slate-800 bg-[#111622] text-slate-100">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-300">Role Metadata</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Programmatic Key</span>
                <span className="font-mono text-amber-400">{role.key}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Role Classification</span>
                <span className="text-white font-medium">{role.roleType} ROLE</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">System Lock Protection</span>
                <span className={role.isSystemProtected ? 'text-red-400 font-bold' : 'text-slate-400'}>
                  {role.isSystemProtected ? 'Protected from Deletion' : 'Custom Configurable'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-400">Last Modified</span>
                <span className="font-mono text-slate-300">{new Date(role.updatedAt).toLocaleDateString()}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-[#111622] text-slate-100">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-300">Grant Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Total Granted Actions</span>
                <span className="font-bold text-white text-sm">{role.permissions.length}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Active Staff Assignments</span>
                <span className="font-bold text-amber-400 text-sm">{role.assignedStaff.length}</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-400">Operational Status</span>
                <span className="font-semibold text-emerald-400">{role.isActive ? 'ACTIVE' : 'INACTIVE'}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Permissions */}
      {activeTab === 'permissions' && (
        <div className="space-y-2">
          {role.permissions.length === 0 ? (
            <Card className="border-slate-800 bg-[#111622] p-8 text-center text-slate-500 text-xs">
              No permissions currently assigned to this role.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {role.permissions.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-slate-800 bg-[#111622] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-xs text-white truncate">{p.displayName}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-mono text-slate-400">
                      {p.moduleName}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-amber-400/90 truncate">{p.key}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Staff */}
      {activeTab === 'staff' && (
        <div className="space-y-2">
          {role.assignedStaff.length === 0 ? (
            <Card className="border-slate-800 bg-[#111622] p-8 text-center text-slate-500 text-xs">
              No staff members currently hold this role.
            </Card>
          ) : (
            role.assignedStaff.map((st) => (
              <Card key={st.assignmentId} className="border-slate-800 bg-[#111622] text-slate-100">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">{st.employeeName}</span>
                      <span className="rounded bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-[10px] text-blue-400 font-semibold">
                        {st.scopeType} SCOPE
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {st.email} &bull; {st.branchName}
                    </p>
                  </div>

                  <Link to={`/employees/${st.employeeId}` as any}>
                    <Button variant="ghost" size="sm" className="text-xs text-slate-300 hover:text-white">
                      View Profile
                      <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  )
}


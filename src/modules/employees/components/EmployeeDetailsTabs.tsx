/**
 * Employee Details Tabs Component
 * Feature: 003-auth-rbac-system
 * @module modules/employees/components/EmployeeDetailsTabs
 */

import React, { useState } from 'react'
import {
  User,
  Shield,
  Building2,
  Calendar,
  Mail,
  Phone,
  Briefcase,
  CheckCircle,
  Clock,
  Ban,
  Sliders,
  History,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import type { EmployeeDetail } from '../types/employee.types'

interface EmployeeDetailsTabsProps {
  employee: EmployeeDetail
  onDeactivate?: () => void
}

export function EmployeeDetailsTabs({ employee, onDeactivate }: EmployeeDetailsTabsProps) {
  const [activeTab, setActiveTab] = useState<'profile' | 'roles' | 'overrides'>('profile')

  return (
    <div className="space-y-6">
      {/* Employee Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-800 bg-[#0f1420] p-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 font-bold text-xl border border-amber-500/30">
            {employee.firstName[0]}
            {employee.lastName[0]}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">{employee.fullName}</h2>
              <span className="font-mono text-xs text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                {employee.employeeNumber}
              </span>
              {employee.isAuthLinked ? (
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                  Supabase Linked
                </span>
              ) : (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                  Unlinked
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {employee.jobTitle || 'Corporate Staff'} &bull; {employee.primaryBranchName || 'No Branch'}
            </p>
          </div>
        </div>

        {employee.status === 'ACTIVE' && (
          <Button
            variant="outline"
            onClick={onDeactivate}
            className="border-red-500/30 text-red-400 hover:bg-red-950/40 hover:text-red-300"
          >
            <Ban className="mr-1.5 h-4 w-4" />
            Deactivate Staff
          </Button>
        )}
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'profile'
              ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/10'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          Profile Overview
        </button>

        <button
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'roles'
              ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/10'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          Assigned Roles ({employee.roles.length})
        </button>

        <button
          onClick={() => setActiveTab('overrides')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'overrides'
              ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/10'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Permission Overrides ({employee.overrides.length})
        </button>
      </div>

      {/* TAB 1: Profile Overview */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-slate-800 bg-[#111622] text-slate-100">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-300">
                Contact & Organizational Info
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> Email
                </span>
                <span className="font-mono text-white">{employee.email}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> Phone
                </span>
                <span className="text-white">{employee.phone || '—'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5" /> Department
                </span>
                <span className="text-white">{employee.departmentName || 'General Staff'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" /> Reporting Branch
                </span>
                <span className="text-white">{employee.primaryBranchName || 'Unassigned'}</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-[#111622] text-slate-100">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-300">
                Account Status & Audit
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Account Status</span>
                <span className="font-semibold text-amber-400">{employee.status}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Invited On</span>
                <span className="text-slate-300 font-mono">
                  {employee.invitedAt ? new Date(employee.invitedAt).toLocaleDateString() : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-800/60">
                <span className="text-slate-400">Joined On</span>
                <span className="text-slate-300 font-mono">
                  {employee.joinedAt ? new Date(employee.joinedAt).toLocaleDateString() : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-400">Profile Created</span>
                <span className="text-slate-300 font-mono">
                  {new Date(employee.createdAt).toLocaleDateString()}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Assigned Roles & Scopes */}
      {activeTab === 'roles' && (
        <div className="space-y-3">
          {employee.roles.length === 0 ? (
            <Card className="border-slate-800 bg-[#111622] p-8 text-center text-slate-500 text-xs">
              No operational roles currently assigned to this staff member.
            </Card>
          ) : (
            employee.roles.map((r) => (
              <Card key={r.assignmentId} className="border-slate-800 bg-[#111622] text-slate-100">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 font-bold border border-amber-500/20">
                      <Shield className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{r.roleName}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                          {r.roleType}
                        </span>
                        <span className="rounded bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                          {r.scopeType} SCOPE
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Active from {new Date(r.effectiveFrom).toLocaleDateString()}
                        {r.effectiveTo ? ` to ${new Date(r.effectiveTo).toLocaleDateString()}` : ' (Indefinite)'}
                      </div>
                    </div>
                  </div>

                  <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                    {r.status}
                  </span>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 3: Individual Permission Overrides */}
      {activeTab === 'overrides' && (
        <div className="space-y-3">
          {employee.overrides.length === 0 ? (
            <Card className="border-slate-800 bg-[#111622] p-8 text-center text-slate-500 text-xs">
              No individual GRANT or DENY overrides configured for this employee.
            </Card>
          ) : (
            employee.overrides.map((ov) => (
              <Card key={ov.id} className="border-slate-800 bg-[#111622] text-slate-100">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${
                          ov.effect === 'DENY'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        {ov.effect}
                      </span>
                      <span className="font-mono text-xs text-white">{ov.permissionKey}</span>
                      <span className="text-xs text-slate-400">({ov.permissionDisplayName})</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Reason: <span className="text-slate-300 italic">"{ov.reason}"</span>
                    </p>
                  </div>

                  <span className="text-xs text-slate-400">{ov.status}</span>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  )
}


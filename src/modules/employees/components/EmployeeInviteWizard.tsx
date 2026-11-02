/**
 * Guided Employee Invitation Wizard Component
 * Feature: 003-auth-rbac-system
 * @module modules/employees/components/EmployeeInviteWizard
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  UserPlus,
  Shield,
  Building2,
  Check,
  ChevronRight,
  ChevronLeft,
  Mail,
  Loader2,
  AlertCircle,
  Building,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { inviteEmployeeSchema, type InviteEmployeeInput } from '../schemas/employee.schema'
import { inviteEmployeeServerFn } from '../api/employees.server'

interface BranchOption {
  id: string
  name: string
}

interface RoleOption {
  id: string
  name: string
  key: string
}

interface EmployeeInviteWizardProps {
  branches?: BranchOption[]
  roles?: RoleOption[]
}

export function EmployeeInviteWizard({
  branches = [
    { id: '1', name: 'Main HQ Branch' },
    { id: '2', name: 'Downtown Retail Store' },
  ],
  roles = [
    { id: '1', name: 'Store Manager', key: 'store_manager' },
    { id: '2', name: 'Cashier', key: 'cashier' },
    { id: '3', name: 'Inventory Clerk', key: 'inventory_clerk' },
    { id: '4', name: 'Auditor', key: 'auditor' },
  ],
}: EmployeeInviteWizardProps) {
  const [currentStep, setCurrentStep] = useState(1)
  const [selectedRole, setSelectedRole] = useState<string>('')
  const [scopeType, setScopeType] = useState<'COMPANY' | 'BRANCH' | 'WAREHOUSE'>('BRANCH')
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<InviteEmployeeInput>({
    resolver: zodResolver(inviteEmployeeSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      jobTitle: '',
      primaryBranchId: branches[0]?.id || '1',
      status: 'DRAFT',
    },
  })

  const formValues = watch()

  const onSubmit = async (data: InviteEmployeeInput) => {
    setServerError(null)

    const payload: InviteEmployeeInput = {
      ...data,
      initialRoles: selectedRole
        ? [
            {
              roleId: selectedRole,
              scopeType,
              targetBranchIds: scopeType === 'BRANCH' ? [data.primaryBranchId] : undefined,
            },
          ]
        : undefined,
    }

    try {
      const result = await inviteEmployeeServerFn({ data: payload })
      if (result.success) {
        setIsSuccess(true)
        setTimeout(() => {
          navigate({ to: '/employees' as any })
        }, 2500)
      } else {
        setServerError(result.message || 'Failed to dispatch invitation')
      }
    } catch (err: any) {
      setServerError(err.message || 'Failed to process employee invitation')
    }
  }

  const nextStep = () => setCurrentStep((s) => Math.min(s + 1, 3))
  const prevStep = () => setCurrentStep((s) => Math.max(s - 1, 1))

  return (
    <Card className="max-w-2xl mx-auto border-[#222d42] bg-[#111622] text-slate-100 shadow-2xl">
      <CardHeader className="border-b border-slate-800 pb-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold text-white">
                Invite Corporate Staff Member
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Step-by-step employee provisioning and invitation dispatch
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-mono text-slate-400">
            <span className={`px-2 py-0.5 rounded ${currentStep === 1 ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800'}`}>1</span>
            <span className={`px-2 py-0.5 rounded ${currentStep === 2 ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800'}`}>2</span>
            <span className={`px-2 py-0.5 rounded ${currentStep === 3 ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800'}`}>3</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        {serverError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <div>{serverError}</div>
          </div>
        )}

        {isSuccess ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <Check className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-white">Invitation Dispatched!</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              An invitation email with access token has been sent to{' '}
              <strong className="text-amber-400">{formValues.email}</strong>. Redirecting to employee directory...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* STEP 1: Personal Details */}
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">First Name *</label>
                    <Input
                      placeholder="Marcus"
                      className="border-slate-800 bg-slate-900/80 text-white"
                      {...register('firstName')}
                    />
                    {errors.firstName && (
                      <p className="text-[11px] text-red-400">{errors.firstName.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Last Name *</label>
                    <Input
                      placeholder="Vance"
                      className="border-slate-800 bg-slate-900/80 text-white"
                      {...register('lastName')}
                    />
                    {errors.lastName && (
                      <p className="text-[11px] text-red-400">{errors.lastName.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Work Email *</label>
                  <Input
                    type="email"
                    placeholder="marcus.vance@company.com"
                    className="border-slate-800 bg-slate-900/80 text-white"
                    {...register('email')}
                  />
                  {errors.email && (
                    <p className="text-[11px] text-red-400">{errors.email.message}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Job Title</label>
                    <Input
                      placeholder="Senior Inventory Manager"
                      className="border-slate-800 bg-slate-900/80 text-white"
                      {...register('jobTitle')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Contact Phone</label>
                    <Input
                      placeholder="+1 (555) 019-2834"
                      className="border-slate-800 bg-slate-900/80 text-white"
                      {...register('phone')}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Branch & Reporting Assignment */}
            {currentStep === 2 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Primary Reporting Branch *
                  </label>
                  <select
                    className="w-full rounded-md border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                    {...register('primaryBranchId')}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id} className="bg-slate-900">
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500">
                    Home operational unit where this employee is primarily stationed.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Employee Badge / Number (Optional)
                  </label>
                  <Input
                    placeholder="EMP-00921"
                    className="border-slate-800 bg-slate-900/80 text-white font-mono"
                    {...register('employeeNumber')}
                  />
                  <p className="text-[11px] text-slate-500">
                    Leave empty to auto-generate a sequential corporate staff code.
                  </p>
                </div>
              </div>
            )}

            {/* STEP 3: Initial Role & Scope Selection */}
            {currentStep === 3 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-300">Initial Role</label>
                  <div className="grid grid-cols-2 gap-2">
                    {roles.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRole(r.id)}
                        className={`flex items-center justify-between p-3 rounded-lg border text-left text-xs transition-all ${
                          selectedRole === r.id
                            ? 'border-amber-400 bg-amber-500/10 text-white font-medium'
                            : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <span>{r.name}</span>
                        {selectedRole === r.id && <Check className="h-4 w-4 text-amber-400" />}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedRole && (
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <label className="text-xs font-medium text-slate-300">Operational Scope</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['COMPANY', 'BRANCH', 'WAREHOUSE'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setScopeType(st)}
                          className={`p-2.5 rounded-lg border text-center text-xs font-medium transition-all ${
                            scopeType === st
                              ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {scopeType === 'COMPANY' && 'Access spans all branches and warehouses.'}
                      {scopeType === 'BRANCH' && 'Access bounded strictly to assigned branch.'}
                      {scopeType === 'WAREHOUSE' && 'Access restricted to specific warehouse floor.'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800">
              {currentStep > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={prevStep}
                  className="border-slate-700 text-slate-300 hover:bg-slate-800"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Back
                </Button>
              ) : (
                <Link to={'/employees' as any}>
                  <Button variant="ghost" className="text-slate-400 hover:text-white">
                    Cancel
                  </Button>
                </Link>
              )}

              {currentStep < 3 ? (
                <Button
                  type="button"
                  onClick={nextStep}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
                >
                  Next Step
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Dispatching Invitation...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Send Invitation
                    </>
                  )}
                </Button>
              )}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}


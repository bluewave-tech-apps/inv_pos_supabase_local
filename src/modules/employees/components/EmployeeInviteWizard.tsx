/**
 * Guided Employee Creation & Direct Provisioning Wizard
 * Feature: Employee Direct User Provisioning & Password Security Lifecycle
 * @module modules/employees/components/EmployeeInviteWizard
 */

import React, { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  UserPlus,
  Shield,
  Building2,
  Check,
  ChevronRight,
  ChevronLeft,
  Mail,
  Phone,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
  CheckCheck,
  Loader2,
  AlertCircle,
  Building,
  ExternalLink,
} from 'lucide-react'
import { FaWhatsapp } from 'react-icons/fa'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  createEmployeeDirectSchema,
  type CreateEmployeeDirectInput,
} from '../schemas/employee.schema'
import { createEmployeeDirectServerFn } from '../api/employees.server'
import { getRolesServerFn } from '@/modules/rbac/api/roles.server'
import { listBranchesServerFn } from '@/modules/organization/api/organization.server'

interface BranchOption {
  id: string
  name: string
}

interface RoleOption {
  id: string
  name: string
  key: string
  description?: string | null
}

interface EmployeeInviteWizardProps {
  branches?: BranchOption[]
  roles?: RoleOption[]
}

function generateDefaultPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnpqrstuvwxyz'
  const numbers = '23456789'
  const symbols = '!@#$%&*+'

  const getRandom = (chars: string) => chars[Math.floor(Math.random() * chars.length)]

  const chars = [
    getRandom(upper),
    getRandom(upper),
    getRandom(lower),
    getRandom(lower),
    getRandom(numbers),
    getRandom(numbers),
    getRandom(symbols),
    getRandom(symbols),
  ]
  const all = upper + lower + numbers + symbols
  while (chars.length < 12) {
    chars.push(getRandom(all))
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export function EmployeeInviteWizard({
  branches: initialBranches,
  roles: initialRoles,
}: EmployeeInviteWizardProps) {
  const [currentStep, setCurrentStep] = useState(1)
  const [selectedRole, setSelectedRole] = useState<string>('')
  const [scopeType, setScopeType] = useState<'COMPANY' | 'BRANCH' | 'WAREHOUSE'>('BRANCH')
  const [defaultPassword, setDefaultPassword] = useState<string>(() => generateDefaultPassword())
  const [showPassword, setShowPassword] = useState(false)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [createdResult, setCreatedResult] = useState<{
    employeeId: string
    name: string
    email: string
    phone: string
    temporaryPassword: string
    roleName: string
  } | null>(null)

  const navigate = useNavigate()

  // 1. Fetch real roles from DB
  const { data: dbRoles, isLoading: isRolesLoading } = useQuery({
    queryKey: ['roles-active-list'],
    queryFn: async () => {
      const allRoles = await getRolesServerFn()
      return allRoles.filter((r) => r.isActive)
    },
    staleTime: 60 * 1000,
  })

  // 2. Fetch real branches from DB
  const { data: dbBranches, isLoading: isBranchesLoading } = useQuery({
    queryKey: ['branches-list'],
    queryFn: async () => {
      const branches = await listBranchesServerFn()
      return Array.isArray(branches) ? branches : []
    },
    staleTime: 60 * 1000,
  })

  const availableRoles: RoleOption[] =
    dbRoles && dbRoles.length > 0
      ? dbRoles.map((r) => ({
          id: r.id,
          name: r.name,
          key: r.key,
          description: r.description,
        }))
      : initialRoles || [
          { id: '1', name: 'Cashier', key: 'cashier', description: 'Storefront checkout & sales' },
          { id: '2', name: 'Store Manager', key: 'store_manager', description: 'Branch management' },
          { id: '3', name: 'Inventory Clerk', key: 'inventory_clerk', description: 'Warehouse operations' },
          { id: '4', name: 'Auditor', key: 'auditor', description: 'Financial verification' },
        ]

  const availableBranches: BranchOption[] =
    dbBranches && dbBranches.length > 0
      ? dbBranches.map((b: any) => ({
          id: b.id.toString(),
          name: b.name,
        }))
      : initialBranches || [
          { id: '1', name: 'Main HQ Branch' },
          { id: '2', name: 'Downtown Retail Store' },
        ]

  // Auto-generate / Pre-select baseline role when roles are loaded
  useEffect(() => {
    if (availableRoles.length > 0 && !selectedRole) {
      const defaultRole =
        availableRoles.find((r) => r.key === 'cashier') ||
        availableRoles.find((r) => r.key === 'sales_representative') ||
        availableRoles[0]

      if (defaultRole) {
        setSelectedRole(defaultRole.id)
      }
    }
  }, [availableRoles, selectedRole])

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateEmployeeDirectInput>({
    resolver: zodResolver(createEmployeeDirectSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      jobTitle: '',
      primaryBranchId: availableBranches[0]?.id || '1',
      status: 'ACTIVE',
      initialPassword: defaultPassword,
    },
  })

  // Keep form's initialPassword synchronized with state
  useEffect(() => {
    setValue('initialPassword', defaultPassword)
  }, [defaultPassword, setValue])

  // Sync branch default when branches load
  useEffect(() => {
    if (availableBranches.length > 0) {
      setValue('primaryBranchId', availableBranches[0].id)
    }
  }, [availableBranches, setValue])

  const formValues = watch()

  const handleRegeneratePassword = () => {
    const freshPass = generateDefaultPassword()
    setDefaultPassword(freshPass)
    setValue('initialPassword', freshPass)
  }

  const copyToClipboard = async (text: string, fieldKey: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(fieldKey)
      setTimeout(() => setCopiedField(null), 2000)
    } catch (e) {
      console.warn('Failed to copy text:', e)
    }
  }

  const onSubmit = async (data: CreateEmployeeDirectInput) => {
    setServerError(null)

    const payload: CreateEmployeeDirectInput = {
      ...data,
      initialPassword: defaultPassword,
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
      const result = await createEmployeeDirectServerFn({ data: payload })
      if (result.success) {
        const assignedRole = availableRoles.find((r) => r.id === selectedRole)
        setCreatedResult({
          employeeId: result.employeeId,
          name: `${data.firstName} ${data.lastName}`,
          email: data.email,
          phone: data.phone,
          temporaryPassword: defaultPassword,
          roleName: assignedRole ? assignedRole.name : 'Standard Staff',
        })
      } else {
        setServerError(result.message || 'Failed to create employee user')
      }
    } catch (err: any) {
      setServerError(err.message || 'Failed to process employee creation')
    }
  }

  const nextStep = () => setCurrentStep((s) => Math.min(s + 1, 3))
  const prevStep = () => setCurrentStep((s) => Math.max(s - 1, 1))

  // WhatsApp and Email Share Message formatting
  const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/auth/login` : '/auth/login'
  
  const shareMessage = createdResult
    ? `Hello ${createdResult.name},\n\nYour corporate employee account for the Inventory & POS Operations Platform is ready.\n\nLogin Credentials:\n• Email: ${createdResult.email}\n• Temporary Password: ${createdResult.temporaryPassword}\n• Role: ${createdResult.roleName}\n• Login Portal: ${portalUrl}\n\n*Important Security Notice*: You will be required to change your temporary password immediately upon your first sign in.`
    : ''

  const handleShareWhatsApp = () => {
    if (!createdResult) return
    const cleanPhone = createdResult.phone.replace(/[^0-9]/g, '')
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(shareMessage)}`
    window.open(url, '_blank')
  }

  const handleShareEmail = () => {
    if (!createdResult) return
    const subject = `Welcome to the Team — Your Account Credentials`
    const url = `mailto:${createdResult.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(shareMessage)}`
    window.open(url, '_blank')
  }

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
                Create & Provision Employee
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Direct account provisioning with default credentials and instant credential sharing
              </CardDescription>
            </div>
          </div>

          {!createdResult && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-400">
              <span
                className={`px-2 py-0.5 rounded ${
                  currentStep === 1
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800'
                }`}
              >
                1
              </span>
              <span
                className={`px-2 py-0.5 rounded ${
                  currentStep === 2
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800'
                }`}
              >
                2
              </span>
              <span
                className={`px-2 py-0.5 rounded ${
                  currentStep === 3
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800'
                }`}
              >
                3
              </span>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-6">
        {serverError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <div>{serverError}</div>
          </div>
        )}

        {/* COMPLETION & CREDENTIAL SHARING SCREEN */}
        {createdResult ? (
          <div className="space-y-6 py-2">
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-lg">
                <Check className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-white">Employee Account Created!</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                User profile and credentials have been provisioned in Supabase Auth & Database. Deliver credentials using the share actions below.
              </p>
            </div>

            {/* Credentials Card */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Credentials Summary
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-400 border border-amber-500/20">
                  Password Change Required on First Login
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Staff Member:</span>
                  <span className="text-white font-medium">{createdResult.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Assigned Role:</span>
                  <span className="text-white font-medium">{createdResult.roleName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Work Email:</span>
                  <span className="text-white font-mono">{createdResult.email}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Contact Phone:</span>
                  <span className="text-white font-mono">{createdResult.phone}</span>
                </div>
              </div>

              {/* Temporary Password Highlight Box */}
              <div className="pt-2 border-t border-slate-800/80">
                <span className="text-[11px] font-medium text-slate-400 block mb-1">
                  Default Temporary Password:
                </span>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm font-mono text-amber-300">
                    <span>
                      {showPassword ? createdResult.temporaryPassword : '••••••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-slate-400 hover:text-white ml-2"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(createdResult.temporaryPassword, 'password')}
                    className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                  >
                    {copiedField === 'password' ? (
                      <>
                        <CheckCheck className="h-3.5 w-3.5 text-emerald-400 mr-1" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 mr-1" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* Direct Sharing Buttons */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-400 block">
                Direct Credential Delivery Options:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Share via WhatsApp */}
                <Button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="w-full bg-[#25D366] hover:bg-[#20ba59] text-slate-950 font-semibold shadow-md flex items-center justify-center gap-2"
                >
                  <FaWhatsapp className="h-4 w-4" />
                  <span>Send via WhatsApp</span>
                </Button>

                {/* Share via Email */}
                <Button
                  type="button"
                  onClick={handleShareEmail}
                  className="w-full bg-sky-600 hover:bg-sky-500 text-white font-semibold shadow-md flex items-center justify-center gap-2"
                >
                  <Mail className="h-4 w-4" />
                  <span>Send via Email</span>
                </Button>
              </div>

              {/* Copy All Info button */}
              <Button
                type="button"
                variant="outline"
                onClick={() => copyToClipboard(shareMessage, 'all')}
                className="w-full border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white text-xs"
              >
                {copiedField === 'all' ? (
                  <>
                    <CheckCheck className="h-3.5 w-3.5 text-emerald-400 mr-1.5" />
                    Complete Credentials Copied to Clipboard!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 mr-1.5" />
                    Copy Full Invitation Message to Clipboard
                  </>
                )}
              </Button>
            </div>

            {/* Back to Employees Directory */}
            <div className="pt-4 border-t border-slate-800 text-center">
              <Link to={'/employees' as any}>
                <Button className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold px-6">
                  Done & Return to Staff Directory
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* STEP 1: Personal & Mandatory Contact Details */}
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

                {/* Mandatory Work Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300 flex items-center justify-between">
                    <span>Work Email *</span>
                    <span className="text-[10px] text-amber-400">Required for authentication</span>
                  </label>
                  <div className="relative">
                    <Input
                      type="email"
                      placeholder="marcus.vance@company.com"
                      className="pl-9 border-slate-800 bg-slate-900/80 text-white"
                      {...register('email')}
                    />
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  </div>
                  {errors.email && (
                    <p className="text-[11px] text-red-400">{errors.email.message}</p>
                  )}
                </div>

                {/* Mandatory Contact Phone */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300 flex items-center justify-between">
                    <span>Contact Phone *</span>
                    <span className="text-[10px] text-amber-400">Required for WhatsApp delivery</span>
                  </label>
                  <div className="relative">
                    <Input
                      placeholder="+1 (555) 019-2834"
                      className="pl-9 border-slate-800 bg-slate-900/80 text-white"
                      {...register('phone')}
                    />
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  </div>
                  {errors.phone && (
                    <p className="text-[11px] text-red-400">{errors.phone.message}</p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Include country code for direct WhatsApp delivery (e.g., +15550192834).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Job Title</label>
                  <Input
                    placeholder="Senior Inventory Specialist"
                    className="border-slate-800 bg-slate-900/80 text-white"
                    {...register('jobTitle')}
                  />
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
                    {availableBranches.map((b) => (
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

            {/* STEP 3: Real Database Roles & Default Temporary Password */}
            {currentStep === 3 && (
              <div className="space-y-5">
                {/* Real Roles List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">
                      Select Assigned Role *
                    </label>
                    {isRolesLoading && (
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" /> Loading roles from DB...
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                    {availableRoles.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRole(r.id)}
                        className={`flex flex-col text-left p-3 rounded-lg border transition-all ${
                          selectedRole === r.id
                            ? 'border-amber-400 bg-amber-500/10 text-white font-medium'
                            : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-semibold text-xs text-slate-200">{r.name}</span>
                          {selectedRole === r.id && (
                            <Check className="h-4 w-4 text-amber-400 shrink-0" />
                          )}
                        </div>
                        {r.description && (
                          <span className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {r.description}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scope Selection */}
                {selectedRole && (
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <label className="text-xs font-medium text-slate-300">
                      Operational Scope
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['COMPANY', 'BRANCH', 'WAREHOUSE'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setScopeType(st)}
                          className={`p-2 rounded-lg border text-center text-xs font-medium transition-all ${
                            scopeType === st
                              ? 'border-amber-400 bg-amber-500/10 text-amber-300'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Default Password Configuration Box */}
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4" />
                      Generated Default Password
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Forced update on first login
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        value={defaultPassword}
                        onChange={(e) => {
                          setDefaultPassword(e.target.value)
                          setValue('initialPassword', e.target.value)
                        }}
                        className="border-slate-800 bg-slate-900 text-white font-mono text-sm pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRegeneratePassword}
                      className="border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white text-xs shrink-0"
                      title="Generate new random password"
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      Regenerate
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    This temporary password will be stored and ready to share via WhatsApp or Email once created.
                  </p>
                </div>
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
                  onClick={async () => {
                    // Validate current step fields before progressing
                    if (currentStep === 1) {
                      if (!formValues.firstName || !formValues.lastName || !formValues.email || !formValues.phone) {
                        setServerError('First name, last name, email, and phone are all required.')
                        return
                      }
                      setServerError(null)
                    }
                    nextStep()
                  }}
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
                      Creating Employee...
                    </>
                  ) : (
                    <>
                      <UserPlus className="mr-2 h-4 w-4" />
                      Create & Share Credentials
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

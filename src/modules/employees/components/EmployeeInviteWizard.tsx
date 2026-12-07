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
import { useTranslation } from 'react-i18next'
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
import { cn } from '@/lib/utils'
import {
  createEmployeeDirectSchema,
  type CreateEmployeeDirectInput,
} from '../schemas/employee.schema'
import { inviteEmployeeServerFn } from '../api/employees.server'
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
  isModal?: boolean
  onSuccess?: (employee: { id: string; name: string; email: string }) => void
  onClose?: () => void
}

function generateDefaultPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnpqrstuvwxyz'
  const numbers = '23456789'
  const symbols = '!@#$%&*+'

  const getRandom = (chars: string) => {
    const buf = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buf)
    return chars[buf[0] % chars.length]
  }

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
    const buf = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buf)
    const j = buf[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export function EmployeeInviteWizard({
  branches: initialBranches,
  roles: initialRoles,
  isModal,
  onSuccess,
  onClose,
}: EmployeeInviteWizardProps) {
  const { t } = useTranslation()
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
      const result = await inviteEmployeeServerFn({ data: payload })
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
        onSuccess?.({
          id: result.employeeId,
          name: `${data.firstName} ${data.lastName}`,
          email: data.email,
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
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleShareEmail = () => {
    if (!createdResult) return
    const subject = `Welcome to the Team — Your Account Credentials`
    const url = `mailto:${createdResult.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(shareMessage)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <Card className={cn('max-w-2xl mx-auto border-border bg-card text-foreground shadow-2xl', isModal && 'max-w-full border-0 bg-transparent shadow-none')}>
      <CardHeader className="border-b border-border pb-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold text-foreground">
                {t('employees.wizard.title')}
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                {t('employees.wizard.subtitle')}
              </CardDescription>
            </div>
          </div>

          {!createdResult && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
              <span
                className={`px-2 py-0.5 rounded ${
                  currentStep === 1
                    ? 'bg-primary text-primary-foreground font-bold'
                    : 'bg-secondary'
                }`}
              >
                1
              </span>
              <span
                className={`px-2 py-0.5 rounded ${
                  currentStep === 2
                    ? 'bg-primary text-primary-foreground font-bold'
                    : 'bg-secondary'
                }`}
              >
                2
              </span>
              <span
                className={`px-2 py-0.5 rounded ${
                  currentStep === 3
                    ? 'bg-primary text-primary-foreground font-bold'
                    : 'bg-secondary'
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
          <div className="mb-4 flex items-start gap-2.5 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>{serverError}</div>
          </div>
        )}

        {/* COMPLETION & CREDENTIAL SHARING SCREEN */}
        {createdResult ? (
          <div className="space-y-6 py-2">
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)] border border-[var(--status-emerald-border)]">
                <Check className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-foreground">{t('employees.wizard.createSuccess')}</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                {t('employees.wizard.createSuccessDesc')}
              </p>
            </div>

            {/* Credentials Card */}
            <div className="rounded-xl border border-border bg-card/60 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-border/80 pb-2">
                <span className="text-xs font-semibold text-foreground/85 uppercase tracking-wider">
                  Credentials Summary
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-400 border border-amber-500/20">
                  Password Change Required on First Login
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground block">Staff Member:</span>
                  <span className="text-foreground font-medium">{createdResult.name}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Assigned Role:</span>
                  <span className="text-foreground font-medium">{createdResult.roleName}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Work Email:</span>
                  <span className="text-foreground font-mono">{createdResult.email}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Contact Phone:</span>
                  <span className="text-foreground font-mono">{createdResult.phone}</span>
                </div>
              </div>

              {/* Temporary Password Highlight Box */}
              <div className="pt-2 border-t border-border/80">
                <span className="text-[11px] font-medium text-muted-foreground block mb-1">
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
                      className="text-muted-foreground hover:text-white ml-2"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(createdResult.temporaryPassword, 'password')}
                    className="border-border bg-card text-foreground hover:bg-secondary/80"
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
              <span className="text-xs font-semibold text-muted-foreground block">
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
                className="w-full border-border bg-card text-foreground/85 hover:bg-secondary/80 hover:text-white text-xs"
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

            {/* Back to Employees Directory / Finish */}
            <div className="pt-4 border-t border-border text-center">
              {onClose ? (
                <Button
                  type="button"
                  onClick={onClose}
                  className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold px-8"
                >
                  {t('employees.wizard.backToList')}
                </Button>
              ) : (
                <Link to={'/employees' as any}>
                  <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold px-6">
                    {t('employees.wizard.backToList')}
                  </Button>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* STEP 1: Personal & Mandatory Contact Details */}
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground/85">
                      {t('employees.wizard.firstName')} *
                    </label>
                    <Input
                      placeholder="Marcus"
                      className="border-border bg-card/80 text-foreground"
                      {...register('firstName')}
                    />
                    {errors.firstName && (
                      <p className="text-[11px] text-red-400">{errors.firstName.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground/85">
                      {t('employees.wizard.lastName')} *
                    </label>
                    <Input
                      placeholder="Vance"
                      className="border-border bg-card/80 text-foreground"
                      {...register('lastName')}
                    />
                    {errors.lastName && (
                      <p className="text-[11px] text-red-400">{errors.lastName.message}</p>
                    )}
                  </div>
                </div>

                {/* Mandatory Work Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/85 flex items-center justify-between">
                    <span>{t('employees.wizard.emailLabel')} *</span>
                    <span className="text-[10px] text-amber-400">Required</span>
                  </label>
                  <div className="relative">
                    <Input
                      type="email"
                      placeholder="marcus.vance@company.com"
                      className="pl-9 border-border bg-card/80 text-foreground"
                      {...register('email')}
                    />
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                  {errors.email && (
                    <p className="text-[11px] text-red-400">{errors.email.message}</p>
                  )}
                </div>

                {/* Mandatory Contact Phone */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/85 flex items-center justify-between">
                    <span>{t('employees.wizard.phoneLabel')} *</span>
                    <span className="text-[10px] text-amber-400">Required</span>
                  </label>
                  <div className="relative">
                    <Input
                      placeholder="+1 (555) 019-2834"
                      className="pl-9 border-border bg-card/80 text-foreground"
                      {...register('phone')}
                    />
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  </div>
                  {errors.phone && (
                    <p className="text-[11px] text-red-400">{errors.phone.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/85">
                    {t('employees.detail.jobTitle')}
                  </label>
                  <Input
                    placeholder="Senior Inventory Specialist"
                    className="border-border bg-card/80 text-foreground"
                    {...register('jobTitle')}
                  />
                </div>
              </div>
            )}

            {/* STEP 2: Branch & Reporting Assignment */}
            {currentStep === 2 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/85">
                    {t('employees.wizard.branchSelect')} *
                  </label>
                  <select
                    className="w-full rounded-md border border-border bg-card/80 px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                    {...register('primaryBranchId')}
                  >
                    {availableBranches.map((b) => (
                      <option key={b.id} value={b.id} className="bg-card">
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/85">
                    {t('employees.detail.code')}
                  </label>
                  <Input
                    placeholder="EMP-00921"
                    className="border-border bg-card/80 text-foreground font-mono"
                    {...register('employeeNumber')}
                  />
                </div>
              </div>
            )}

            {/* STEP 3: Real Database Roles & Default Temporary Password */}
            {currentStep === 3 && (
              <div className="space-y-5">
                {/* Real Roles List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground/85">
                      {t('employees.wizard.roleSelect')} *
                    </label>
                    {isRolesLoading && (
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" /> {t('common.actions.loading')}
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
                            : 'border-border bg-card/50 text-muted-foreground hover:border-border-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-semibold text-xs text-foreground">{r.name}</span>
                          {selectedRole === r.id && (
                            <Check className="h-4 w-4 text-amber-400 shrink-0" />
                          )}
                        </div>
                        {r.description && (
                          <span className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                            {r.description}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scope Selection */}
                {selectedRole && (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <label className="text-xs font-medium text-foreground/85">
                      {t('security.roles.colScope')}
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
                              : 'border-border bg-card/50 text-muted-foreground hover:border-border-strong'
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
                      {t('employees.wizard.tempPassword')}
                    </label>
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
                        className="border-border bg-card text-foreground font-mono text-sm pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white"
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
                      className="border-border bg-card text-foreground/85 hover:bg-secondary/80 hover:text-white text-xs shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      {t('common.actions.refresh')}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              {currentStep > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={prevStep}
                  className="border-border text-foreground/85 hover:bg-secondary/80"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  {t('common.actions.back')}
                </Button>
              ) : onClose ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onClose}
                  className="text-muted-foreground hover:text-white"
                >
                  {t('common.actions.cancel')}
                </Button>
              ) : (
                <Link to={'/employees' as any}>
                  <Button variant="ghost" className="text-muted-foreground hover:text-white">
                    {t('common.actions.cancel')}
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
                  className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold"
                >
                  {t('employees.wizard.nextStep')}
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t('common.actions.loading')}
                    </>
                  ) : (
                    <>
                      <UserPlus className="mr-2 h-4 w-4" />
                      {t('employees.wizard.sendInvite')}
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

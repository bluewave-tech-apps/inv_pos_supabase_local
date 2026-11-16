import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CheckCircle2, Plus, Settings, Shield, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  useRefundPolicies,
  useRefundReasons,
  useUpsertRefundPolicy,
  useUpsertRefundReason,
} from '../../api/useRefunds'

type PaymentMethodKey =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'MOBILE_WALLET'
  | 'STORE_CREDIT'
  | 'GIFT_CARD'
  | 'OTHER'

const ALL_METHODS: PaymentMethodKey[] = [
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]

export function RefundConfigPage() {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { hasPermission: can } = useAuthorization()

  const canManageReasons = can('refunds.config.manage_reasons') || can('refunds.manage_reasons')
  const canManagePolicies = can('refunds.config.manage_policies') || can('refunds.manage_policies')

  const [tab, setTab] = useState<'reasons' | 'policies'>('reasons')
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null)

  const { data: reasons } = useRefundReasons()
  const { data: policies } = useRefundPolicies()
  const upsertReason = useUpsertRefundReason()
  const upsertPolicy = useUpsertRefundPolicy()

  // Reason form state
  const [rCode, setRCode] = useState('')
  const [rNameEn, setRNameEn] = useState('')
  const [rNameAr, setRNameAr] = useState('')
  const [rReqApproval, setRReqApproval] = useState(false)
  const [rReqPhysical, setRReqPhysical] = useState(true)
  const [rReqInspect, setRReqInspect] = useState(true)

  // Policy form state
  const [pCode, setPCode] = useState('DEFAULT_POLICY')
  const [pNameEn, setPNameEn] = useState('Standard Store Refund Policy')
  const [pNameAr, setPNameAr] = useState('سياسة الاسترداد الافتراضية')
  const [pIsDefault, setPIsDefault] = useState(true)
  const [pBranchId, setPBranchId] = useState('')
  const [pMaxDays, setPMaxDays] = useState('14')
  const [pAutoLimit, setPAutoLimit] = useState('100.0000')
  const [pApprovalLevels, setPApprovalLevels] = useState('1')
  const [pAllowSelf, setPAllowSelf] = useState(false)
  const [pAllowNoInv, setPAllowNoInv] = useState(false)
  const [pAllowNoRet, setPAllowNoRet] = useState(false)
  const [pReqInspect, setPReqInspect] = useState(true)
  const [pAllowSplit, setPAllowSplit] = useState(true)
  const [pMethods, setPMethods] = useState<PaymentMethodKey[]>([
    'CASH',
    'CARD',
    'STORE_CREDIT',
    'BANK_TRANSFER',
  ])

  const handleSaveReason = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    try {
      await upsertReason.mutateAsync({
        code: rCode.trim().toUpperCase(),
        nameEn: rNameEn.trim(),
        nameAr: rNameAr.trim(),
        requiresApproval: rReqApproval,
        requiresPhysicalReturn: rReqPhysical,
        requiresInspection: rReqInspect,
        isActive: true,
      })
      setFeedback({ ok: true, msg: isAr ? 'تم حفظ سبب الاسترداد بنجاح.' : 'Refund reason saved.' })
      setRCode('')
      setRNameEn('')
      setRNameAr('')
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message ?? 'Failed to save reason' })
    }
  }

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    try {
      await upsertPolicy.mutateAsync({
        policyCode: pCode.trim().toUpperCase(),
        nameEn: pNameEn.trim(),
        nameAr: pNameAr.trim(),
        isDefault: pIsDefault,
        isActive: true,
        rules: [
          {
            branchId: pBranchId.trim() || null,
            maxReturnDays: Number(pMaxDays) || 14,
            maxAmountWithoutApproval: Number(pAutoLimit || 0).toFixed(4),
            approvalLevelsRequired: Number(pApprovalLevels) || 1,
            allowSelfApproval: pAllowSelf,
            allowRefundWithoutInvoice: pAllowNoInv,
            allowRefundWithoutReturn: pAllowNoRet,
            requireReturnInspection: pReqInspect,
            allowSplitRefundPayments: pAllowSplit,
            allowedPaymentMethods: pMethods.length > 0 ? pMethods : ['CASH'],
            promotionClawbackMode: 'PROPORTIONAL_ALLOCATION',
            priority: 10,
            isActive: true,
          },
        ],
      })
      setFeedback({ ok: true, msg: isAr ? 'تم حفظ السياسة والقواعد بنجاح.' : 'Policy & rules saved.' })
    } catch (err: any) {
      setFeedback({ ok: false, msg: err?.message ?? 'Failed to save policy' })
    }
  }

  const toggleMethod = (m: PaymentMethodKey) => {
    setPMethods((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
    )
  }

  return (
    <div className="space-y-6 p-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/refunds">
              <ArrowLeft className="h-4 w-4 me-1.5" />
              {t('nav.dashboard', 'Dashboard')}
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Settings className="h-5 w-5 text-primary" />
              {t('config.title', 'Refund Policies & Reasons Configuration')}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={tab === 'reasons' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('reasons')}
          >
            {t('config.reasonsTab', 'Refund Reasons')}
          </Button>
          <Button
            variant={tab === 'policies' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('policies')}
          >
            <Shield className="h-4 w-4 me-1.5" />
            {t('config.policiesTab', 'Policy Rules & Limits')}
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-md border px-4 py-3 text-sm flex items-center gap-2 ${
            feedback.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {tab === 'reasons' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManageReasons && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr ? 'إضافة / تعديل سبب استرداد' : 'Upsert Refund Reason'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveReason} className="space-y-3">
                  <div>
                    <Label className="text-xs">Code</Label>
                    <Input
                      required
                      value={rCode}
                      onChange={(e) => setRCode(e.target.value)}
                      placeholder="DAMAGED_IN_TRANSIT"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Name (English)</Label>
                    <Input
                      required
                      value={rNameEn}
                      onChange={(e) => setRNameEn(e.target.value)}
                      placeholder="Damaged Product"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Name (Arabic)</Label>
                    <Input
                      required
                      dir="rtl"
                      value={rNameAr}
                      onChange={(e) => setRNameAr(e.target.value)}
                      placeholder="منتج تالف"
                    />
                  </div>
                  <div className="space-y-1.5 pt-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rReqApproval}
                        onChange={(e) => setRReqApproval(e.target.checked)}
                      />
                      <span>Always Require Approval</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rReqPhysical}
                        onChange={(e) => setRReqPhysical(e.target.checked)}
                      />
                      <span>Requires Physical Return</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rReqInspect}
                        onChange={(e) => setRReqInspect(e.target.checked)}
                      />
                      <span>Requires Inspection</span>
                    </label>
                  </div>
                  <Button type="submit" className="w-full" disabled={upsertReason.isPending}>
                    <Plus className="h-4 w-4 me-1.5" />
                    {isAr ? 'حفظ السبب' : 'Save Reason'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={canManageReasons ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <CardHeader>
              <CardTitle className="text-base">{t('config.reasonsTab', 'Refund Reasons')}</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>EN</TableHead>
                    <TableHead>AR</TableHead>
                    <TableHead>Flags</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(reasons ?? []).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.code}</TableCell>
                      <TableCell className="text-xs">{r.nameEn}</TableCell>
                      <TableCell className="text-xs" dir="rtl">
                        {r.nameAr}
                      </TableCell>
                      <TableCell className="text-xs space-x-1">
                        {r.requiresApproval && <Badge variant="secondary">Approval</Badge>}
                        {r.requiresPhysicalReturn && <Badge variant="outline">Return</Badge>}
                        {r.requiresInspection && <Badge variant="outline">Inspect</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'policies' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {canManagePolicies && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr ? 'إنشاء / تحديث سياسة استرداد' : 'Upsert Policy & Rule'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSavePolicy} className="space-y-3">
                  <div>
                    <Label className="text-xs">Policy Code</Label>
                    <Input required value={pCode} onChange={(e) => setPCode(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Name (EN)</Label>
                      <Input required value={pNameEn} onChange={(e) => setPNameEn(e.target.value)} />
                    </div>
                    <div>
                      <Label className="text-xs">Name (AR)</Label>
                      <Input
                        required
                        dir="rtl"
                        value={pNameAr}
                        onChange={(e) => setPNameAr(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs">Branch ID</Label>
                      <Input
                        value={pBranchId}
                        onChange={(e) => setPBranchId(e.target.value)}
                        placeholder="All"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">{t('config.maxReturnDays', 'Window (d)')}</Label>
                      <Input
                        type="number"
                        min="0"
                        value={pMaxDays}
                        onChange={(e) => setPMaxDays(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {t('config.approvalLevelsRequired', 'Levels')}
                      </Label>
                      <Input
                        type="number"
                        min="0"
                        max="5"
                        value={pApprovalLevels}
                        onChange={(e) => setPApprovalLevels(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {t('config.maxAmountWithoutApproval', 'Auto-Approve Limit')}
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pAutoLimit}
                      onChange={(e) => setPAutoLimit(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 text-xs pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pIsDefault}
                        onChange={(e) => setPIsDefault(e.target.checked)}
                      />
                      <span>Set as Default Policy</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pReqInspect}
                        onChange={(e) => setPReqInspect(e.target.checked)}
                      />
                      <span>{t('config.requireInspection', 'Require Inspection')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pAllowNoInv}
                        onChange={(e) => setPAllowNoInv(e.target.checked)}
                      />
                      <span>{t('config.allowWithoutInvoice', 'Allow Without Invoice')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pAllowNoRet}
                        onChange={(e) => setPAllowNoRet(e.target.checked)}
                      />
                      <span>{t('config.allowWithoutReturn', 'Allow Without Physical Return')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pAllowSplit}
                        onChange={(e) => setPAllowSplit(e.target.checked)}
                      />
                      <span>{t('config.allowSplitPayments', 'Allow Split Payments')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pAllowSelf}
                        onChange={(e) => setPAllowSelf(e.target.checked)}
                      />
                      <span>{t('config.allowSelfApproval', 'Allow Self-Approval')}</span>
                    </label>
                  </div>
                  <div>
                    <Label className="text-xs">Allowed Refund Methods</Label>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {ALL_METHODS.map((m) => (
                        <Button
                          key={m}
                          type="button"
                          size="sm"
                          variant={pMethods.includes(m) ? 'default' : 'outline'}
                          className="h-7 text-[11px]"
                          onClick={() => toggleMethod(m)}
                        >
                          {m}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={upsertPolicy.isPending}>
                    {isAr ? 'حفظ السياسة' : 'Save Policy & Rule'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={canManagePolicies ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <CardHeader>
              <CardTitle className="text-base">
                {t('config.policiesTab', 'Policy Rules & Limits')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {(policies ?? []).map((p: any) => (
                <div key={p.id} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-xs font-semibold">{p.policyCode}</span> —{' '}
                      <span className="text-sm font-medium">{isAr ? p.nameAr : p.nameEn}</span>
                    </div>
                    {p.isDefault && <Badge>DEFAULT</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground space-y-1">
                    {(p.rules ?? []).map((rule: any) => (
                      <div key={rule.id} className="flex flex-wrap gap-3 border-t pt-1.5">
                        <span>Window: {rule.maxReturnDays}d</span>
                        <span>Auto-Limit: {String(rule.maxAmountWithoutApproval)}</span>
                        <span>Levels: {rule.approvalLevelsRequired}</span>
                        <span>NoInv: {rule.allowRefundWithoutInvoice ? 'Yes' : 'No'}</span>
                        <span>NoRet: {rule.allowRefundWithoutReturn ? 'Yes' : 'No'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CheckCircle2, Plus, Settings, Shield, XCircle } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  useRefundPolicies,
  useRefundReasons,
  useUpsertRefundPolicy,
  useUpsertRefundReason,
} from '../../api/useRefunds'
import type { RefundReasonDTO } from '../../types/refund.types'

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

  const loadReasonIntoForm = (r: RefundReasonDTO) => {
    setRCode(r.code)
    setRNameEn(r.nameEn)
    setRNameAr(r.nameAr)
    setRReqApproval(r.requiresApproval)
    setRReqPhysical(r.requiresPhysicalReturn)
    setRReqInspect(r.requiresInspection)
  }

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
      setFeedback({
        ok: true,
        msg: t('config.reasonSaved', 'Refund reason saved.'),
      })
      setRCode('')
      setRNameEn('')
      setRNameAr('')
    } catch (err: unknown) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : t('config.saveReasonFailed', 'Failed to save reason'),
      })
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
      setFeedback({
        ok: true,
        msg: t('config.policySaved', 'Policy & rules saved.'),
      })
    } catch (err: unknown) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : t('config.savePolicyFailed', 'Failed to save policy'),
      })
    }
  }

  const toggleMethod = (m: PaymentMethodKey) => {
    setPMethods((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]))
  }

  return (
    <div className="space-y-6 p-6" dir={isAr ? 'rtl' : 'ltr'}>
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as 'reasons' | 'policies')}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button asChild variant="outline" size="sm">
              <Link to="/refunds">
                <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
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

          <TabsList>
            <TabsTrigger value="reasons">
              {t('config.reasonsTab', 'Refund Reasons')}
            </TabsTrigger>
            <TabsTrigger value="policies" className="gap-1.5">
              <Shield className="h-4 w-4" />
              {t('config.policiesTab', 'Policy Rules & Limits')}
            </TabsTrigger>
          </TabsList>
        </div>

        {feedback && (
          <Alert variant={feedback.ok ? 'success' : 'destructive'}>
            {feedback.ok ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            <AlertDescription>{feedback.msg}</AlertDescription>
          </Alert>
        )}

        <TabsContent value="reasons" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {canManageReasons && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t('config.upsertReasonTitle', 'Upsert Refund Reason')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveReason} className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="reason-code" className="text-xs">
                        {t('config.codeLabel', 'Code')}
                      </Label>
                      <Input
                        id="reason-code"
                        required
                        value={rCode}
                        onChange={(e) => setRCode(e.target.value)}
                        placeholder={t('config.codePlaceholder', 'DAMAGED_IN_TRANSIT')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="reason-name-en" className="text-xs">
                        {t('config.nameEnLabel', 'Name (English)')}
                      </Label>
                      <Input
                        id="reason-name-en"
                        required
                        value={rNameEn}
                        onChange={(e) => setRNameEn(e.target.value)}
                        placeholder={t('config.nameEnPlaceholder', 'Damaged Product')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="reason-name-ar" className="text-xs">
                        {t('config.nameArLabel', 'Name (Arabic)')}
                      </Label>
                      <Input
                        id="reason-name-ar"
                        required
                        dir="rtl"
                        value={rNameAr}
                        onChange={(e) => setRNameAr(e.target.value)}
                        placeholder={t('config.nameArPlaceholder', 'منتج تالف')}
                      />
                    </div>
                    <div className="space-y-2.5 pt-2">
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="reason-req-approval"
                          checked={rReqApproval}
                          onCheckedChange={setRReqApproval}
                        />
                        <Label htmlFor="reason-req-approval" className="text-xs cursor-pointer">
                          {t('config.alwaysRequireApproval', 'Always Require Approval')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="reason-req-physical"
                          checked={rReqPhysical}
                          onCheckedChange={setRReqPhysical}
                        />
                        <Label htmlFor="reason-req-physical" className="text-xs cursor-pointer">
                          {t('config.requiresPhysicalReturn', 'Requires Physical Return')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="reason-req-inspect"
                          checked={rReqInspect}
                          onCheckedChange={setRReqInspect}
                        />
                        <Label htmlFor="reason-req-inspect" className="text-xs cursor-pointer">
                          {t('config.requiresInspection', 'Requires Inspection')}
                        </Label>
                      </div>
                    </div>
                    <Button type="submit" className="w-full" disabled={upsertReason.isPending}>
                      <Plus className="h-4 w-4 me-1.5" />
                      {t('config.saveReason', 'Save Reason')}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}

            <Card className={canManageReasons ? 'lg:col-span-2' : 'lg:col-span-3'}>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('config.reasonsTab', 'Refund Reasons')}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('config.tableCode', 'Code')}</TableHead>
                      <TableHead>{t('config.tableEn', 'EN')}</TableHead>
                      <TableHead>{t('config.tableAr', 'AR')}</TableHead>
                      <TableHead>{t('config.tableFlags', 'Flags')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {((reasons ?? []) as RefundReasonDTO[]).map((r) => (
                      <TableRow
                        key={r.id}
                        className={canManageReasons ? 'cursor-pointer hover:bg-muted/50' : undefined}
                        onClick={() => canManageReasons && loadReasonIntoForm(r)}
                      >
                        <TableCell className="font-mono text-xs">{r.code}</TableCell>
                        <TableCell className="text-xs">{r.nameEn}</TableCell>
                        <TableCell className="text-xs" dir="rtl">
                          {r.nameAr}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="flex flex-wrap gap-1.5">
                            {r.requiresApproval && <Badge variant="warning">{t('config.flagApproval', 'Approval')}</Badge>}
                            {r.requiresPhysicalReturn && <Badge variant="outline">{t('config.flagReturn', 'Return')}</Badge>}
                            {r.requiresInspection && <Badge variant="outline">{t('config.flagInspect', 'Inspect')}</Badge>}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="policies" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {canManagePolicies && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t('config.upsertPolicyTitle', 'Upsert Policy & Rule')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSavePolicy} className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="policy-code" className="text-xs">
                        {t('config.policyCodeLabel', 'Policy Code')}
                      </Label>
                      <Input
                        id="policy-code"
                        required
                        value={pCode}
                        onChange={(e) => setPCode(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="policy-name-en" className="text-xs">
                          {t('config.policyNameEnLabel', 'Name (EN)')}
                        </Label>
                        <Input
                          id="policy-name-en"
                          required
                          value={pNameEn}
                          onChange={(e) => setPNameEn(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="policy-name-ar" className="text-xs">
                          {t('config.policyNameArLabel', 'Name (AR)')}
                        </Label>
                        <Input
                          id="policy-name-ar"
                          required
                          dir="rtl"
                          value={pNameAr}
                          onChange={(e) => setPNameAr(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="policy-branch-id" className="text-xs">
                          {t('config.branchIdLabel', 'Branch ID')}
                        </Label>
                        <Input
                          id="policy-branch-id"
                          value={pBranchId}
                          onChange={(e) => setPBranchId(e.target.value)}
                          placeholder={t('config.branchAllPlaceholder', 'All')}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="policy-max-days" className="text-xs">
                          {t('config.maxReturnDays', 'Window (d)')}
                        </Label>
                        <Input
                          id="policy-max-days"
                          type="number"
                          min="0"
                          value={pMaxDays}
                          onChange={(e) => setPMaxDays(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="policy-levels" className="text-xs">
                          {t('config.approvalLevelsRequired', 'Levels')}
                        </Label>
                        <Input
                          id="policy-levels"
                          type="number"
                          min="0"
                          max="5"
                          value={pApprovalLevels}
                          onChange={(e) => setPApprovalLevels(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="policy-auto-limit" className="text-xs">
                        {t('config.maxAmountWithoutApproval', 'Auto-Approve Limit')}
                      </Label>
                      <Input
                        id="policy-auto-limit"
                        type="number"
                        step="0.01"
                        min="0"
                        value={pAutoLimit}
                        onChange={(e) => setPAutoLimit(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2.5 pt-2">
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="policy-is-default"
                          checked={pIsDefault}
                          onCheckedChange={setPIsDefault}
                        />
                        <Label htmlFor="policy-is-default" className="text-xs cursor-pointer">
                          {t('config.setAsDefault', 'Set as Default Policy')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="policy-req-inspect"
                          checked={pReqInspect}
                          onCheckedChange={setPReqInspect}
                        />
                        <Label htmlFor="policy-req-inspect" className="text-xs cursor-pointer">
                          {t('config.requireInspection', 'Require Inspection')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="policy-allow-no-inv"
                          checked={pAllowNoInv}
                          onCheckedChange={setPAllowNoInv}
                        />
                        <Label htmlFor="policy-allow-no-inv" className="text-xs cursor-pointer">
                          {t('config.allowWithoutInvoice', 'Allow Without Invoice')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="policy-allow-no-ret"
                          checked={pAllowNoRet}
                          onCheckedChange={setPAllowNoRet}
                        />
                        <Label htmlFor="policy-allow-no-ret" className="text-xs cursor-pointer">
                          {t('config.allowWithoutReturn', 'Allow Without Physical Return')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="policy-allow-split"
                          checked={pAllowSplit}
                          onCheckedChange={setPAllowSplit}
                        />
                        <Label htmlFor="policy-allow-split" className="text-xs cursor-pointer">
                          {t('config.allowSplitPayments', 'Allow Split Payments')}
                        </Label>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          id="policy-allow-self"
                          checked={pAllowSelf}
                          onCheckedChange={setPAllowSelf}
                        />
                        <Label htmlFor="policy-allow-self" className="text-xs cursor-pointer">
                          {t('config.allowSelfApproval', 'Allow Self-Approval')}
                        </Label>
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs">{t('config.allowedMethods', 'Allowed Refund Methods')}</Label>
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
                            {t(`paymentMethods.${m}`, m)}
                          </Button>
                        ))}
                      </div>
                    </div>
                    <Button type="submit" className="w-full" disabled={upsertPolicy.isPending}>
                      {t('config.savePolicy', 'Save Policy & Rule')}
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
                {(policies ?? []).map((p) => (
                  <div key={p.id} className="rounded-lg border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono text-xs font-semibold">{p.policyCode}</span> —{' '}
                        <span className="text-sm font-medium">{isAr ? p.nameAr : p.nameEn}</span>
                      </div>
                      {p.isDefault && <Badge>{t('common.defaultBadge', 'DEFAULT')}</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground space-y-1">
                      {(p.rules ?? []).map((rule) => (
                        <div key={rule.id} className="flex flex-wrap gap-3 border-t pt-1.5">
                          <span>{t('config.ruleWindow', 'Window')}: {rule.maxReturnDays}</span>
                          <span>{t('config.ruleAutoLimit', 'Auto-Limit')}: {String(rule.maxAmountWithoutApproval)}</span>
                          <span>{t('config.ruleLevels', 'Levels')}: {rule.approvalLevelsRequired}</span>
                          <span>{t('config.ruleNoInv', 'NoInv')}: {rule.allowRefundWithoutInvoice ? t('common.yes', 'Yes') : t('common.no', 'No')}</span>
                          <span>{t('config.ruleNoRet', 'NoRet')}: {rule.allowRefundWithoutReturn ? t('common.yes', 'Yes') : t('common.no', 'No')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

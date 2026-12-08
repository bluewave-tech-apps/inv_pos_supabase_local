import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Layers, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  createTaxGroupServerFn,
  listTaxesServerFn,
  listTaxGroupsServerFn,
} from '@/modules/taxes/api/tax-management.server'
import { TaxStatusBadge } from '../ui/TaxStatusBadge'
import { TaxEmptyState, TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

export function TaxGroupsPage() {
  const { t } = useTranslation('taxes')
  const queryClient = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedTaxIds, setSelectedTaxIds] = useState<string[]>([])

  const groupsQuery = useQuery({
    queryKey: ['taxes', 'groups'],
    queryFn: () => listTaxGroupsServerFn(),
  })

  const taxesQuery = useQuery({
    queryKey: ['taxes', 'list', 'active-for-groups'],
    queryFn: () => listTaxesServerFn({ data: { isActive: true } }),
  })

  const createGroupMutation = useMutation({
    mutationFn: () =>
      createTaxGroupServerFn({
        data: {
          code,
          name,
          description: description || null,
          isActive: true,
          items: selectedTaxIds.map((taxId, idx) => ({
            taxId,
            sequence: (idx + 1) * 100,
            isActive: true,
          })),
        },
      }),
    onSuccess: () => {
      toast.success('Tax group created')
      setCode('')
      setName('')
      setDescription('')
      setSelectedTaxIds([])
      queryClient.invalidateQueries({ queryKey: ['taxes', 'groups'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create tax group')
    },
  })

  const toggleTax = (taxId: string) => {
    setSelectedTaxIds((prev) =>
      prev.includes(taxId) ? prev.filter((id) => id !== taxId) : [...prev, taxId],
    )
  }

  return (
    <ScreenGuard screenKey="taxes.groups">
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Layers className="h-6 w-6 text-primary" />
            {t('pages.groupsTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            Bundle multiple ordered taxes into reusable company tax groups
          </p>
        </div>

        <PermissionGate permission="tax_groups.manage">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('actions.createGroup')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>{t('fields.code')}</Label>
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="GRP_VAT_EXCISE" />
                </div>
                <div className="space-y-1">
                  <Label>{t('fields.name')}</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="VAT + Excise Group" />
                </div>
                <div className="space-y-1">
                  <Label>{t('fields.description')}</Label>
                  <Input value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Member Taxes</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {taxesQuery.data?.map((tax) => (
                    <label
                      key={tax.id}
                      className="flex items-center gap-2 border rounded-lg p-2.5 text-sm cursor-pointer"
                    >
                      <Checkbox
                        checked={selectedTaxIds.includes(tax.id)}
                        onCheckedChange={() => toggleTax(tax.id)}
                      />
                      <span>
                        <span className="font-mono font-medium">{tax.code}</span> — {tax.name}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <Button
                disabled={createGroupMutation.isPending || !code || !name || selectedTaxIds.length === 0}
                onClick={() => createGroupMutation.mutate()}
              >
                <Plus className="h-4 w-4 mr-1.5" />
                {t('actions.createGroup')}
              </Button>
            </CardContent>
          </Card>
        </PermissionGate>

        {groupsQuery.isLoading ? (
          <TaxLoadingState />
        ) : groupsQuery.isError ? (
          <TaxErrorState
            message={groupsQuery.error instanceof Error ? groupsQuery.error.message : 'Failed to load groups'}
            onRetry={() => groupsQuery.refetch()}
          />
        ) : (groupsQuery.data?.length ?? 0) === 0 ? (
          <TaxEmptyState title={t('empty.groups')} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupsQuery.data?.map((grp) => (
              <Card key={grp.id}>
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-base">{grp.name}</CardTitle>
                    <p className="text-xs font-mono text-muted-foreground">{grp.code}</p>
                  </div>
                  <TaxStatusBadge isActive={grp.isActive} />
                </CardHeader>
                <CardContent className="space-y-2">
                  {grp.description && (
                    <p className="text-xs text-muted-foreground">{grp.description}</p>
                  )}
                  <div className="space-y-1">
                    {grp.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs border rounded px-2.5 py-1.5"
                      >
                        <span>
                          <span className="font-mono font-medium">{item.taxCode}</span> — {item.taxName}
                        </span>
                        <span className="text-muted-foreground">
                          Seq {item.sequence} · {item.calculationMethod}
                          {item.isCompound ? ' (Compound)' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ScreenGuard>
  )
}

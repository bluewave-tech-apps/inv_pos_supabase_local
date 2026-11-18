import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link2, Plus, Vault } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  createCashRegisterServerFn,
  pairTerminalRegisterServerFn,
  updateCashRegisterServerFn,
} from '../../api/pos-registers.api'
import type { PosCashRegisterDto, PosTerminalDto } from '../../types/pos.types'

export interface CashRegisterRowDto extends PosCashRegisterDto {
  storeName: string
  branchName: string
  currencyCode: string
  pairedTerminals: Array<{
    id: string
    posTerminalId: string
    isDefault: boolean
    isActive: boolean
  }>
}

export interface CashRegisterTableProps {
  registers: CashRegisterRowDto[]
  stores: Array<{ id: string; code: string; name: string }>
  currencies: Array<{ id: number; code: string; name: string }>
  terminals: PosTerminalDto[]
  canCreate?: boolean
  canUpdate?: boolean
  canPair?: boolean
}

export function CashRegisterTable({
  registers,
  stores,
  currencies,
  terminals,
  canCreate = true,
  canUpdate = true,
  canPair = true,
}: CashRegisterTableProps) {
  const { t } = useTranslation('pos')
  const queryClient = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [pairTarget, setPairTarget] = useState<CashRegisterRowDto | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [storeId, setStoreId] = useState(stores[0]?.id ?? '')
  const [registerCode, setRegisterCode] = useState('')
  const [name, setName] = useState('')
  const [currencyId, setCurrencyId] = useState<number>(currencies[0]?.id ?? 1)

  const [pairTerminalId, setPairTerminalId] = useState('')
  const [pairIsDefault, setPairIsDefault] = useState(false)
  const [pairIsActive, setPairIsActive] = useState(true)

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['pos-cash-registers'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      createCashRegisterServerFn({
        data: {
          storeId: storeId || stores[0]?.id || '',
          registerCode,
          name,
          currencyId,
        },
      }),
    onSuccess: async () => {
      setErrorMessage(null)
      setCreateOpen(false)
      setRegisterCode('')
      setName('')
      await refresh()
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : 'Failed to create register.'),
  })

  const toggleStatusMutation = useMutation({
    mutationFn: (reg: CashRegisterRowDto) =>
      updateCashRegisterServerFn({
        data: {
          registerId: reg.id,
          payload: {
            isActive: !reg.isActive,
            status: reg.isActive ? 'INACTIVE' : 'ACTIVE',
          },
        },
      }),
    onSuccess: refresh,
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : 'Failed to update register.'),
  })

  const pairMutation = useMutation({
    mutationFn: () => {
      if (!pairTarget) throw new Error('No register selected.')
      return pairTerminalRegisterServerFn({
        data: {
          posTerminalId: pairTerminalId,
          cashRegisterId: pairTarget.id,
          isDefault: pairIsDefault,
          isActive: pairIsActive,
        },
      })
    },
    onSuccess: async () => {
      setErrorMessage(null)
      setPairTarget(null)
      await refresh()
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : 'Failed to pair register.'),
  })

  const sameStoreTerminals = pairTarget
    ? terminals.filter((t) => t.storeId === pairTarget.storeId)
    : []

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMessage}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Vault className="h-4 w-4 text-amber-400" />
            Store Cash Registers ({registers.length})
          </CardTitle>
          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Cash Register
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('registers.registerName', 'Register')}</TableHead>
                <TableHead>{t('registers.store', 'Store / Branch')}</TableHead>
                <TableHead>{t('registers.status', 'Status')}</TableHead>
                <TableHead>{t('registers.activeDrawerSession', 'Active Drawer Session')}</TableHead>
                <TableHead>{t('registers.pairedTerminals', 'Paired Terminals')}</TableHead>
                <TableHead className="text-right">{t('registers.actions', 'Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {registers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    No cash registers configured yet.
                  </TableCell>
                </TableRow>
              ) : (
                registers.map((reg) => (
                  <TableRow key={reg.id}>
                    <TableCell>
                      <div className="font-semibold text-foreground">{reg.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {reg.registerCode} · {reg.currencyCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{reg.storeName}</div>
                      <div className="text-muted-foreground">{reg.branchName}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={reg.isActive && reg.status === 'ACTIVE' ? 'default' : 'secondary'}>
                        {reg.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {reg.activeSession ? (
                        <div className="space-y-0.5">
                          <Badge
                            variant="outline"
                            className="border-emerald-500/40 text-emerald-300"
                          >
                            {reg.activeSession.status} (#{reg.activeSession.id})
                          </Badge>
                          <div className="text-[11px] text-muted-foreground">
                            Expected: {reg.activeSession.expectedCash.toFixed(2)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Closed / Available</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {reg.pairedTerminals.length === 0 ? (
                        <span className="text-muted-foreground">Unpaired</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {reg.pairedTerminals.map((link) => {
                            const term = terminals.find((t) => t.id === link.posTerminalId)
                            return (
                              <Badge key={link.id} variant="outline" className="text-[11px]">
                                {term?.terminalCode ?? link.posTerminalId}
                                {link.isDefault ? ' (Default)' : ''}
                              </Badge>
                            )
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {canPair && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPairTarget(reg)
                              const firstStoreTerm = terminals.find((t) => t.storeId === reg.storeId)
                              setPairTerminalId(firstStoreTerm?.id ?? '')
                              setPairIsDefault(false)
                              setPairIsActive(true)
                            }}
                          >
                            <Link2 className="mr-1 h-3.5 w-3.5" />
                            Pair Terminal
                          </Button>
                        )}
                        {canUpdate && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={toggleStatusMutation.isPending}
                            onClick={() => toggleStatusMutation.mutate(reg)}
                          >
                            {reg.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Cash Register</DialogTitle>
            <DialogDescription>
              Create a store-scoped physical cash drawer that can be flexibly paired to terminals.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Store</Label>
              <select
                value={storeId || stores[0]?.id || ''}
                onChange={(e) => setStoreId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Register Code</Label>
                <Input
                  value={registerCode}
                  onChange={(e) => setRegisterCode(e.target.value)}
                  placeholder="REG-01"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <select
                  value={currencyId}
                  onChange={(e) => setCurrencyId(Number(e.target.value))}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Register Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Front Counter Drawer A"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={createMutation.isPending || registerCode.trim().length < 2 || name.trim().length < 2}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Creating...' : 'Create Register'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(pairTarget)}
        onOpenChange={(open) => {
          if (!open) setPairTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pair Register to Terminal</DialogTitle>
            <DialogDescription>
              Link {pairTarget?.registerCode} to any terminal in store {pairTarget?.storeName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Store Terminal</Label>
              <select
                value={pairTerminalId}
                onChange={(e) => setPairTerminalId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">Select terminal...</option>
                {sameStoreTerminals.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.terminalCode} — {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <div className="text-xs font-medium">Set as Default Drawer</div>
                <div className="text-[11px] text-muted-foreground">
                  Pre-select this cash register when opening sessions on the terminal.
                </div>
              </div>
              <Switch checked={pairIsDefault} onCheckedChange={setPairIsDefault} />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div className="text-xs font-medium">Pairing Active</div>
              <Switch checked={pairIsActive} onCheckedChange={setPairIsActive} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPairTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!pairTerminalId || pairMutation.isPending}
              onClick={() => pairMutation.mutate()}
            >
              {pairMutation.isPending ? 'Saving...' : 'Save Pairing'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}


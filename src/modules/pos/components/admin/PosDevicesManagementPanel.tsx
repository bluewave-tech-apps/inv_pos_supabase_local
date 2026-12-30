import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  Ban,
  Cpu,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  assignPosDeviceTerminalServerFn,
  configurePosPrinterServerFn,
  deactivatePosPrinterServerFn,
  listPosDevicesServerFn,
  listPosPrintersServerFn,
  recordPosDeviceHeartbeatServerFn,
  registerPosDeviceServerFn,
  updatePosDeviceStatusServerFn,
} from '../../api/pos-devices.api'
import { getPosSettingsHierarchyOptionsServerFn } from '../../api/pos-settings.api'
import type { PosDeviceDto, PosDeviceType, PosTerminalPrinterDto } from '../../types/pos.types'

const DEVICE_TYPES: PosDeviceType[] = [
  'COUNTER_TERMINAL',
  'TABLET',
  'MOBILE_HANDHELD',
  'SELF_SERVICE_KIOSK',
  'BARCODE_SCANNER',
  'CARD_READER',
  'CUSTOMER_DISPLAY',
]

export const PosDevicesManagementPanel: React.FC = () => {
  const { t, i18n } = useTranslation('pos')
  const isAr = i18n.language.startsWith('ar')
  const qc = useQueryClient()
  const [selectedTerminalId, setSelectedTerminalId] = useState<string>('')
  const [search, setSearch] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // New device form
  const [newStoreId, setNewStoreId] = useState('')
  const [newTerminalId, setNewTerminalId] = useState('')
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<PosDeviceType>('COUNTER_TERMINAL')
  const [newSerial, setNewSerial] = useState('')
  const [newIp, setNewIp] = useState('')

  // Revoke dialog
  const [revokeTarget, setRevokeTarget] = useState<PosDeviceDto | null>(null)
  const [revokeReason, setRevokeReason] = useState('')

  // New printer form
  const [printerTerminalId, setPrinterTerminalId] = useState('')
  const [printerDeviceId, setPrinterDeviceId] = useState('')
  const [printerName, setPrinterName] = useState('')
  const [printerConn, setPrinterConn] = useState<'USB' | 'NETWORK' | 'BLUETOOTH' | 'BROWSER'>('USB')
  const [printerIp, setPrinterIp] = useState('')
  const [printerPort, setPrinterPort] = useState('9100')
  const [printerPaper, setPrinterPaper] = useState<'A4' | 'A5' | 'THERMAL_80MM' | 'THERMAL_58MM'>(
    'THERMAL_80MM'
  )
  const [printerDefault, setPrinterDefault] = useState(true)
  const [printerAutoPrint, setPrinterAutoPrint] = useState(true)

  const { data: hierarchy } = useQuery({
    queryKey: ['pos-settings-hierarchy'],
    queryFn: () => getPosSettingsHierarchyOptionsServerFn(),
  })

  const { data: devices = [], isLoading: devicesLoading } = useQuery({
    queryKey: ['pos-devices', selectedTerminalId, search],
    queryFn: () =>
      listPosDevicesServerFn({
        data: {
          terminalId: selectedTerminalId || undefined,
          search: search.trim() || undefined,
        },
      }),
  })

  const { data: printers = [] } = useQuery({
    queryKey: ['pos-printers', selectedTerminalId],
    queryFn: () =>
      listPosPrintersServerFn({
        data: {
          terminalId: selectedTerminalId || undefined,
        },
      }),
  })

  const registerMutation = useMutation({
    mutationFn: () =>
      registerPosDeviceServerFn({
        data: {
          storeId: newStoreId || hierarchy?.stores[0]?.id || '',
          posTerminalId: newTerminalId || null,
          deviceCode: newCode,
          deviceName: newName,
          deviceType: newType,
          serialNumber: newSerial || null,
          ipAddress: newIp || null,
        },
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setNewCode('')
      setNewName('')
      setNewSerial('')
      setNewIp('')
      qc.invalidateQueries({ queryKey: ['pos-devices'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : t('adminCore.devices.registerFailed')),
  })

  const statusMutation = useMutation({
    mutationFn: (payload: { deviceId: string; status: PosDeviceDto['status']; revocationReason?: string }) =>
      updatePosDeviceStatusServerFn({ data: payload }),
    onSuccess: () => {
      setErrorMsg(null)
      setRevokeTarget(null)
      setRevokeReason('')
      qc.invalidateQueries({ queryKey: ['pos-devices'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : t('adminCore.devices.statusUpdateFailed')),
  })

  const heartbeatMutation = useMutation({
    mutationFn: (deviceId: string) =>
      recordPosDeviceHeartbeatServerFn({ data: { deviceId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pos-devices'] })
    },
  })

  const assignMutation = useMutation({
    mutationFn: (payload: { deviceId: string; terminalId: string | null }) =>
      assignPosDeviceTerminalServerFn({ data: payload }),
    onSuccess: () => {
      setErrorMsg(null)
      qc.invalidateQueries({ queryKey: ['pos-devices'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : t('adminCore.devices.assignFailed')),
  })

  const printerMutation = useMutation({
    mutationFn: () =>
      configurePosPrinterServerFn({
        data: {
          posTerminalId: printerTerminalId || hierarchy?.terminals[0]?.id || '',
          posDeviceId: printerDeviceId || null,
          printerName,
          connectionType: printerConn,
          ipAddress: printerConn === 'NETWORK' ? printerIp : null,
          port: printerConn === 'NETWORK' && printerPort ? Number(printerPort) : null,
          paperSize: printerPaper,
          isDefault: printerDefault,
          autoPrintReceipt: printerAutoPrint,
          isActive: true,
        },
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setPrinterName('')
      setPrinterIp('')
      qc.invalidateQueries({ queryKey: ['pos-printers'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : t('adminCore.devices.savePrinterFailed')),
  })

  const deactivatePrinterMutation = useMutation({
    mutationFn: (printerId: string) => deactivatePosPrinterServerFn({ data: { printerId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-printers'] }),
  })

  const setDefaultPrinter = (p: PosTerminalPrinterDto) => {
    configurePosPrinterServerFn({
      data: {
        printerId: p.id,
        posTerminalId: p.posTerminalId,
        posDeviceId: p.posDeviceId ?? null,
        printerName: p.printerName,
        connectionType: p.connectionType,
        ipAddress: p.ipAddress ?? null,
        port: p.port ?? null,
        paperSize: p.paperSize as 'A4' | 'A5' | 'THERMAL_80MM' | 'THERMAL_58MM',
        isDefault: true,
        autoPrintReceipt: p.autoPrintReceipt,
        isActive: true,
      },
    }).then(() => qc.invalidateQueries({ queryKey: ['pos-printers'] }))
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 pt-5">
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <Label>{t('adminCore.devices.filterByTerminal')}</Label>
            <Select
              value={selectedTerminalId}
              onValueChange={(v) => setSelectedTerminalId(v === '__ALL__' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('adminCore.devices.allCompanyTerminals')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ALL__">{t('adminCore.devices.allCompanyTerminals')}</SelectItem>
                {(hierarchy?.terminals ?? []).map((term) => (
                  <SelectItem key={term.id} value={term.id}>
                    {term.code} - {term.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <Label>{t('adminCore.devices.searchDevices')}</Label>
            <Input
              placeholder={t('adminCore.devices.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => {
              qc.invalidateQueries({ queryKey: ['pos-devices'] })
              qc.invalidateQueries({ queryKey: ['pos-printers'] })
            }}
          >
            <RefreshCw className="me-1.5 h-4 w-4" />
            {t('adminCore.devices.refresh')}
          </Button>
        </CardContent>
      </Card>

      {/* Register POS Hardware Device */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Cpu className="h-4 w-4 text-primary" />
            {t('adminCore.devices.registerHeading')}
          </CardTitle>
          <CardDescription>
            {t('adminCore.devices.registerDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.storeLabel')}</Label>
            <Select value={newStoreId || hierarchy?.stores[0]?.id || ''} onValueChange={setNewStoreId}>
              <SelectTrigger>
                <SelectValue placeholder={t('adminCore.devices.selectStore')} />
              </SelectTrigger>
              <SelectContent>
                {(hierarchy?.stores ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.code} - {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.assignedTerminalLabel')}</Label>
            <Select
              value={newTerminalId || '__NONE__'}
              onValueChange={(v) => setNewTerminalId(v === '__NONE__' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('adminCore.devices.unassigned')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">{t('adminCore.devices.unassignedPool')}</SelectItem>
                {(hierarchy?.terminals ?? []).map((term) => (
                  <SelectItem key={term.id} value={term.id}>
                    {term.code} - {term.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.deviceTypeLabel')}</Label>
            <Select value={newType} onValueChange={(v) => setNewType(v as PosDeviceType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEVICE_TYPES.map((dt) => (
                  <SelectItem key={dt} value={dt}>
                    {t(`adminCore.devices.deviceTypes.${dt}`, { defaultValue: dt })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.deviceCodeLabel')}</Label>
            <Input
              placeholder={t('adminCore.devices.deviceCodePlaceholder')}
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.deviceNameLabel')}</Label>
            <Input
              placeholder={t('adminCore.devices.deviceNamePlaceholder')}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.serialNumberLabel')}</Label>
            <Input
              placeholder={t('adminCore.devices.serialPlaceholder')}
              value={newSerial}
              onChange={(e) => setNewSerial(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('adminCore.devices.ipAddressLabel')}</Label>
            <Input
              placeholder="192.168.10.42"
              value={newIp}
              onChange={(e) => setNewIp(e.target.value)}
            />
          </div>

          <div className="flex items-end">
            <Button
              className="w-full"
              disabled={!newCode.trim() || !newName.trim() || registerMutation.isPending}
              onClick={() => registerMutation.mutate()}
            >
              <Plus className="me-1.5 h-4 w-4" />
              {t('adminCore.devices.registerButton')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Devices Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('adminCore.devices.registeredDevicesCount', { count: devices.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('adminCore.devices.colDevice')}</TableHead>
                <TableHead>{t('adminCore.devices.colType')}</TableHead>
                <TableHead>{t('adminCore.devices.colTerminalAssignment')}</TableHead>
                <TableHead>{t('adminCore.devices.colLastHeartbeat')}</TableHead>
                <TableHead>{t('adminCore.devices.colStatus')}</TableHead>
                <TableHead className="text-end">{t('adminCore.devices.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devicesLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {t('adminCore.devices.loadingDevices')}
                  </TableCell>
                </TableRow>
              ) : devices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {t('adminCore.devices.emptyDevices')}
                  </TableCell>
                </TableRow>
              ) : (
                devices.map((dev) => (
                  <TableRow key={dev.id}>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold">{dev.deviceCode}</div>
                      <div className="text-xs text-muted-foreground">{dev.deviceName}</div>
                      {dev.serialNumber && (
                        <div className="text-[11px] text-muted-foreground">
                          {t('adminCore.devices.snPrefix', { sn: dev.serialNumber })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t(`adminCore.devices.deviceTypes.${dev.deviceType}`, { defaultValue: dev.deviceType })}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={dev.posTerminalId ?? '__NONE__'}
                        onValueChange={(v) =>
                          assignMutation.mutate({
                            deviceId: dev.id,
                            terminalId: v === '__NONE__' ? null : v,
                          })
                        }
                      >
                        <SelectTrigger
                          disabled={dev.status === 'REVOKED'}
                          className="h-8 w-44 text-xs"
                        >
                          <SelectValue placeholder={t('adminCore.devices.unassigned')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__NONE__">{t('adminCore.devices.unassigned')}</SelectItem>
                          {(hierarchy?.terminals ?? [])
                            .filter((term) => term.storeId === dev.storeId)
                            .map((term) => (
                              <SelectItem key={term.id} value={term.id}>
                                {term.code}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {dev.lastSeenAt
                        ? new Date(dev.lastSeenAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')
                        : t('adminCore.devices.never')}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          dev.status === 'ACTIVE'
                            ? 'default'
                            : dev.status === 'REVOKED'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {t(`adminCore.devices.statusLabels.${dev.status}`, { defaultValue: dev.status })}
                      </Badge>
                    </TableCell>
                    <TableCell className="space-x-2 text-end">
                      {dev.status !== 'REVOKED' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => heartbeatMutation.mutate(dev.id)}
                          >
                            <Activity className="me-1 h-3.5 w-3.5" />
                            {t('adminCore.devices.ping')}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setRevokeTarget(dev)}
                          >
                            <Ban className="me-1 h-3.5 w-3.5" />
                            {t('adminCore.devices.revoke')}
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Terminal Printers Config */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Printer className="h-4 w-4 text-primary" />
            {t('adminCore.devices.printersTitle')}
          </CardTitle>
          <CardDescription>
            {t('adminCore.devices.printersDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 rounded-md border p-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label>{t('adminCore.devices.printerTerminalLabel')}</Label>
              <Select
                value={printerTerminalId || hierarchy?.terminals[0]?.id || ''}
                onValueChange={setPrinterTerminalId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('adminCore.devices.selectTerminal')} />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.terminals ?? []).map((term) => (
                    <SelectItem key={term.id} value={term.id}>
                      {term.code} - {term.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminCore.devices.printerNameLabel')}</Label>
              <Input
                placeholder={t('adminCore.devices.printerNamePlaceholder')}
                value={printerName}
                onChange={(e) => setPrinterName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminCore.devices.connectionLabel')}</Label>
              <Select
                value={printerConn}
                onValueChange={(v) => setPrinterConn(v as 'USB' | 'NETWORK' | 'BLUETOOTH' | 'BROWSER')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USB">{t('adminCore.devices.connections.USB')}</SelectItem>
                  <SelectItem value="NETWORK">{t('adminCore.devices.connections.NETWORK')}</SelectItem>
                  <SelectItem value="BLUETOOTH">{t('adminCore.devices.connections.BLUETOOTH')}</SelectItem>
                  <SelectItem value="BROWSER">{t('adminCore.devices.connections.BROWSER')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminCore.devices.paperFormatLabel')}</Label>
              <Select
                value={printerPaper}
                onValueChange={(v) =>
                  setPrinterPaper(v as 'A4' | 'A5' | 'THERMAL_80MM' | 'THERMAL_58MM')
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="THERMAL_80MM">{t('adminCore.devices.paperSizes.THERMAL_80MM')}</SelectItem>
                  <SelectItem value="THERMAL_58MM">{t('adminCore.devices.paperSizes.THERMAL_58MM')}</SelectItem>
                  <SelectItem value="A4">{t('adminCore.devices.paperSizes.A4')}</SelectItem>
                  <SelectItem value="A5">{t('adminCore.devices.paperSizes.A5')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {printerConn === 'NETWORK' && (
              <>
                <div className="space-y-1.5">
                  <Label>{t('adminCore.devices.printerIpLabel')}</Label>
                  <Input
                    placeholder="192.168.10.200"
                    value={printerIp}
                    onChange={(e) => setPrinterIp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('adminCore.devices.portLabel')}</Label>
                  <Input
                    type="number"
                    value={printerPort}
                    onChange={(e) => setPrinterPort(e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label>{t('adminCore.devices.hostDeviceLabel')}</Label>
              <Select
                value={printerDeviceId || '__NONE__'}
                onValueChange={(v) => setPrinterDeviceId(v === '__NONE__' ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('adminCore.devices.none')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">{t('adminCore.devices.none')}</SelectItem>
                  {devices
                    .filter((d) => d.status !== 'REVOKED')
                    .map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.deviceCode}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-4 pt-5">
              <label className="flex items-center gap-2 text-xs">
                <Switch checked={printerDefault} onCheckedChange={setPrinterDefault} />
                {t('adminCore.devices.defaultToggle')}
              </label>
              <label className="flex items-center gap-2 text-xs">
                <Switch checked={printerAutoPrint} onCheckedChange={setPrinterAutoPrint} />
                {t('adminCore.devices.autoPrintToggle')}
              </label>
            </div>
            <div className="flex items-end">
              <Button
                className="w-full"
                disabled={!printerName.trim() || printerMutation.isPending}
                onClick={() => printerMutation.mutate()}
              >
                <Plus className="me-1.5 h-4 w-4" />
                {t('adminCore.devices.savePrinter')}
              </Button>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('adminCore.devices.colPrinter')}</TableHead>
                <TableHead>{t('adminCore.devices.colConnection')}</TableHead>
                <TableHead>{t('adminCore.devices.colPaper')}</TableHead>
                <TableHead>{t('adminCore.devices.colAutoPrint')}</TableHead>
                <TableHead>{t('adminCore.devices.colDefault')}</TableHead>
                <TableHead className="text-end">{t('adminCore.devices.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {printers.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium">{p.printerName}</div>
                    <div className="text-xs text-muted-foreground">
                      {t('adminCore.devices.terminalPrefix', { id: p.posTerminalId.slice(0, 8) })}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {t(`adminCore.devices.connections.${p.connectionType}`, { defaultValue: p.connectionType })}
                    {p.ipAddress ? ` (${p.ipAddress}:${p.port ?? 9100})` : ''}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {t(`adminCore.devices.paperSizes.${p.paperSize}`, { defaultValue: p.paperSize })}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {p.autoPrintReceipt ? t('adminCore.devices.yes') : t('adminCore.devices.no')}
                  </TableCell>
                  <TableCell>
                    {p.isDefault ? (
                      <Badge>{t('adminCore.devices.defaultBadge')}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">{t('adminCore.devices.secondaryBadge')}</span>
                    )}
                  </TableCell>
                  <TableCell className="space-x-2 text-end">
                    {p.isActive && !p.isDefault && (
                      <Button size="sm" variant="outline" onClick={() => setDefaultPrinter(p)}>
                        {t('adminCore.devices.setDefault')}
                      </Button>
                    )}
                    {p.isActive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deactivatePrinterMutation.mutate(p.id)}
                      >
                        {t('adminCore.devices.disable')}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Revoke Confirmation Dialog */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              {t('adminCore.devices.revokeDialogTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('adminCore.devices.revokeDialogDesc', { code: revokeTarget?.deviceCode ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>{t('adminCore.devices.revokeReasonLabel')}</Label>
            <Textarea
              rows={3}
              placeholder={t('adminCore.devices.revokeReasonPlaceholder')}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              {t('adminCore.devices.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={!revokeReason.trim() || statusMutation.isPending}
              onClick={() =>
                revokeTarget &&
                statusMutation.mutate({
                  deviceId: revokeTarget.id,
                  status: 'REVOKED',
                  revocationReason: revokeReason.trim(),
                })
              }
            >
              {t('adminCore.devices.confirmRevoke')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}


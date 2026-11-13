import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to register device.'),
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
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Status update failed.'),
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
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to assign terminal.'),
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
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to save printer.'),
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
            <Label>Filter by Terminal</Label>
            <Select
              value={selectedTerminalId}
              onValueChange={(v) => setSelectedTerminalId(v === '__ALL__' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Company Terminals" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ALL__">All Company Terminals</SelectItem>
                {(hierarchy?.terminals ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.code} - {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-[220px] flex-1 space-y-1.5">
            <Label>Search Devices</Label>
            <Input
              placeholder="Code, name, or serial number..."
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
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Refresh
          </Button>
        </CardContent>
      </Card>

      {/* Register POS Hardware Device */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Cpu className="h-4 w-4 text-primary" />
            Register POS Hardware Device
          </CardTitle>
          <CardDescription>
            Register terminals, tablets, barcode scanners, or payment readers and bind them to a store/terminal.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Store</Label>
            <Select value={newStoreId || hierarchy?.stores[0]?.id || ''} onValueChange={setNewStoreId}>
              <SelectTrigger>
                <SelectValue placeholder="Select store" />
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
            <Label>Assigned Terminal (Optional)</Label>
            <Select
              value={newTerminalId || '__NONE__'}
              onValueChange={(v) => setNewTerminalId(v === '__NONE__' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Unassigned" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">Unassigned (Pool)</SelectItem>
                {(hierarchy?.terminals ?? []).map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.code} - {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Device Type</Label>
            <Select value={newType} onValueChange={(v) => setNewType(v as PosDeviceType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEVICE_TYPES.map((dt) => (
                  <SelectItem key={dt} value={dt}>
                    {dt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Device Code</Label>
            <Input
              placeholder="e.g. DEV-CNTR-01"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Device Name</Label>
            <Input
              placeholder="Front Counter iPad"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Serial Number</Label>
            <Input
              placeholder="SN-992831"
              value={newSerial}
              onChange={(e) => setNewSerial(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>IP Address</Label>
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
              <Plus className="mr-1.5 h-4 w-4" />
              Register Device
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Devices Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registered Devices ({devices.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Device</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Terminal Assignment</TableHead>
                <TableHead>Last Heartbeat</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devicesLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    Loading registered devices...
                  </TableCell>
                </TableRow>
              ) : devices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No POS devices registered matching current filters.
                  </TableCell>
                </TableRow>
              ) : (
                devices.map((dev) => (
                  <TableRow key={dev.id}>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold">{dev.deviceCode}</div>
                      <div className="text-xs text-muted-foreground">{dev.deviceName}</div>
                      {dev.serialNumber && (
                        <div className="text-[11px] text-muted-foreground">SN: {dev.serialNumber}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{dev.deviceType}</Badge>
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
                          <SelectValue placeholder="Unassigned" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__NONE__">Unassigned</SelectItem>
                          {(hierarchy?.terminals ?? [])
                            .filter((t) => t.storeId === dev.storeId)
                            .map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.code}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {dev.lastSeenAt ? new Date(dev.lastSeenAt).toLocaleString() : 'Never'}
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
                        {dev.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      {dev.status !== 'REVOKED' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => heartbeatMutation.mutate(dev.id)}
                          >
                            <Activity className="mr-1 h-3.5 w-3.5" />
                            Ping
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setRevokeTarget(dev)}
                          >
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            Revoke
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
            Terminal Receipt & Document Printers
          </CardTitle>
          <CardDescription>
            Configure thermal 80mm/58mm and A4 printers per terminal. Only one default printer is active per terminal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 rounded-md border p-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Terminal</Label>
              <Select
                value={printerTerminalId || hierarchy?.terminals[0]?.id || ''}
                onValueChange={setPrinterTerminalId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select terminal" />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.terminals ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.code} - {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Printer Name</Label>
              <Input
                placeholder="Epson TM-T88VI"
                value={printerName}
                onChange={(e) => setPrinterName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Connection</Label>
              <Select
                value={printerConn}
                onValueChange={(v) => setPrinterConn(v as 'USB' | 'NETWORK' | 'BLUETOOTH' | 'BROWSER')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USB">USB</SelectItem>
                  <SelectItem value="NETWORK">NETWORK</SelectItem>
                  <SelectItem value="BLUETOOTH">BLUETOOTH</SelectItem>
                  <SelectItem value="BROWSER">BROWSER</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Paper Format</Label>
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
                  <SelectItem value="THERMAL_80MM">THERMAL 80mm</SelectItem>
                  <SelectItem value="THERMAL_58MM">THERMAL 58mm</SelectItem>
                  <SelectItem value="A4">A4</SelectItem>
                  <SelectItem value="A5">A5</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {printerConn === 'NETWORK' && (
              <>
                <div className="space-y-1.5">
                  <Label>Printer IP</Label>
                  <Input
                    placeholder="192.168.10.200"
                    value={printerIp}
                    onChange={(e) => setPrinterIp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Port</Label>
                  <Input
                    type="number"
                    value={printerPort}
                    onChange={(e) => setPrinterPort(e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label>Host Device (Optional)</Label>
              <Select
                value={printerDeviceId || '__NONE__'}
                onValueChange={(v) => setPrinterDeviceId(v === '__NONE__' ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">None</SelectItem>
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
                Default
              </label>
              <label className="flex items-center gap-2 text-xs">
                <Switch checked={printerAutoPrint} onCheckedChange={setPrinterAutoPrint} />
                Auto-print
              </label>
            </div>
            <div className="flex items-end">
              <Button
                className="w-full"
                disabled={!printerName.trim() || printerMutation.isPending}
                onClick={() => printerMutation.mutate()}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Save Printer
              </Button>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Printer</TableHead>
                <TableHead>Connection</TableHead>
                <TableHead>Paper</TableHead>
                <TableHead>Auto Print</TableHead>
                <TableHead>Default</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {printers.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium">{p.printerName}</div>
                    <div className="text-xs text-muted-foreground">Terminal {p.posTerminalId.slice(0, 8)}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {p.connectionType}
                    {p.ipAddress ? ` (${p.ipAddress}:${p.port ?? 9100})` : ''}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{p.paperSize}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">{p.autoPrintReceipt ? 'Yes' : 'No'}</TableCell>
                  <TableCell>
                    {p.isDefault ? <Badge>DEFAULT</Badge> : <span className="text-xs text-muted-foreground">Secondary</span>}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    {p.isActive && !p.isDefault && (
                      <Button size="sm" variant="outline" onClick={() => setDefaultPrinter(p)}>
                        Set Default
                      </Button>
                    )}
                    {p.isActive && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deactivatePrinterMutation.mutate(p.id)}
                      >
                        Disable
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
              Revoke POS Hardware Device
            </DialogTitle>
            <DialogDescription>
              Revoking <span className="font-mono font-semibold">{revokeTarget?.deviceCode}</span> immediately
              blocks new POS sessions and heartbeat check-ins from this device.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Revocation Reason (Mandatory)</Label>
            <Textarea
              rows={3}
              placeholder="e.g. Hardware decommissioned or suspected compromise"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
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
              Confirm Permanent Revocation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}


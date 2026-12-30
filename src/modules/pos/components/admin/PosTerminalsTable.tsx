import React from 'react'
import { Link } from '@tanstack/react-router'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { Eye, Edit, Warehouse, Users, Power, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { PosTerminalDto } from '../../types/pos.types'
import { PosStatusBadge } from '../PosErrorBoundary'

export interface PosTerminalsTableProps {
  terminals: PosTerminalDto[]
  onOpenStatusDialog: (terminal: PosTerminalDto) => void
  onDeleteDraft?: (terminal: PosTerminalDto) => void
}

export function PosTerminalsTable({
  terminals,
  onOpenStatusDialog,
  onDeleteDraft,
}: PosTerminalsTableProps) {
  const { t } = useTranslation('pos')
  const columns = React.useMemo<ColumnDef<PosTerminalDto>[]>(
    () => [
      {
        accessorKey: 'terminalCode',
        header: t('adminExt.terminalsTable.colCode'),
        cell: ({ row }) => (
          <div className="font-mono text-xs font-semibold">{row.original.terminalCode}</div>
        ),
      },
      {
        accessorKey: 'name',
        header: t('adminExt.terminalsTable.colTerminal'),
        cell: ({ row }) => (
          <div>
            <Link
              to="/pos/admin/terminals/$terminalId"
              params={{ terminalId: row.original.id }}
              className="font-medium text-foreground hover:underline"
            >
              {row.original.name}
            </Link>
            <div className="text-xs text-muted-foreground">
              {t(`adminExt.terminalForm.terminalTypes.${row.original.terminalType}.label`, {
                defaultValue: row.original.terminalType,
              })}{' '}
              &middot; {row.original.salesChannel}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'storeName',
        header: t('adminExt.terminalsTable.colStoreBranch'),
        cell: ({ row }) => (
          <div className="text-sm">
            <div>{row.original.storeName || row.original.storeId}</div>
            <div className="text-xs text-muted-foreground">{row.original.branchName}</div>
          </div>
        ),
      },
      {
        accessorKey: 'assignedWarehouseName',
        header: t('adminExt.terminalsTable.colDefaultWarehouse'),
        cell: ({ row }) => (
          <div className="text-sm">
            <div>{row.original.assignedWarehouseName || row.original.assignedWarehouseId}</div>
            <div className="text-xs text-muted-foreground">
              {t(`adminExt.terminalForm.warehousePolicies.${row.original.warehouseSelectionPolicy}.label`, {
                defaultValue: row.original.warehouseSelectionPolicy.replace(/_/g, ' '),
              })}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: t('adminExt.terminalsTable.colStatus'),
        cell: ({ row }) => <PosStatusBadge status={row.original.status} />,
      },
      {
        id: 'registers',
        header: t('adminExt.terminalsTable.colRegisters'),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.registers && row.original.registers.length > 0
              ? row.original.registers.map((r) => r.registerCode || r.cashRegisterId).join(', ')
              : t('registers.unpaired', 'Unpaired')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('adminExt.terminalsTable.colActions'),
        cell: ({ row }) => {
          const item = row.original
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Button variant="ghost" size="sm" asChild title={t('adminExt.terminalsTable.viewDetails')}>
                <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId: item.id }}>
                  <Eye className="h-3.5 w-3.5" />
                </Link>
              </Button>
              <PermissionGate permission="pos.terminal.update">
                {item.status !== 'DECOMMISSIONED' && (
                  <Button variant="ghost" size="sm" asChild title={t('adminExt.terminalsTable.editTerminal')}>
                    <Link
                      to="/pos/admin/terminals/$terminalId/edit"
                      params={{ terminalId: item.id }}
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                )}
              </PermissionGate>
              <PermissionGate permission="pos.terminal.warehouses.view">
                <Button variant="ghost" size="sm" asChild title={t('adminExt.terminalsTable.manageWarehouses')}>
                  <Link
                    to="/pos/admin/terminals/$terminalId/warehouses"
                    params={{ terminalId: item.id }}
                  >
                    <Warehouse className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </PermissionGate>
              <PermissionGate permission="pos.employee.view">
                <Button variant="ghost" size="sm" asChild title={t('adminExt.terminalsTable.manageStaff')}>
                  <Link
                    to="/pos/admin/terminals/$terminalId/employees"
                    params={{ terminalId: item.id }}
                  >
                    <Users className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </PermissionGate>
              <PermissionGate permission="pos.terminal.update">
                {item.status !== 'DECOMMISSIONED' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenStatusDialog(item)}
                    title={t('adminExt.terminalsTable.changeStatus')}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </Button>
                )}
              </PermissionGate>
              {item.status === 'DRAFT' && onDeleteDraft && (
                <PermissionGate permission="pos.terminal.delete">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-400 hover:text-rose-300"
                    onClick={() => onDeleteDraft(item)}
                    title={t('adminExt.terminalsTable.deleteDraft')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </PermissionGate>
              )}
            </div>
          )
        },
      },
    ],
    [onDeleteDraft, onOpenStatusDialog, t]
  )

  const table = useReactTable({
    data: terminals,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="rounded-lg border border-border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((hg) => (
            <TableRow key={hg.id}>
              {hg.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                {t('adminExt.terminalsTable.empty')}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}

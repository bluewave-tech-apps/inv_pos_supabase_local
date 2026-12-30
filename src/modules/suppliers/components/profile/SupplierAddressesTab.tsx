/**
 * Supplier Addresses Tab Component
 * Feature: 009-supplier-management (US2: T029)
 * @module modules/suppliers/components/profile/SupplierAddressesTab
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  CheckCircle2,
  Edit2,
  MapPin,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  createSupplierAddressServerFn,
  deleteSupplierAddressServerFn,
  listSupplierAddressesServerFn,
  updateSupplierAddressServerFn,
} from '../../api/supplier-addresses.api'
import type { AddressType, SupplierAddressDTO } from '../../types/supplier.types'
import { AddressDialog } from './AddressDialog'

interface SupplierAddressesTabProps {
  supplierId: string
}

export const SupplierAddressesTab: React.FC<SupplierAddressesTabProps> = ({ supplierId }) => {
  const { t } = useTranslation('suppliers')
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const canManage =
    hasPermission('suppliers.address.manage') || hasPermission('suppliers.supplier.manage')

  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [selectedAddress, setSelectedAddress] = useState<SupplierAddressDTO | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SupplierAddressDTO | null>(null)

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['supplier-addresses', supplierId],
    queryFn: () => listSupplierAddressesServerFn({ data: supplierId }),
  })

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      id?: string
      type: AddressType
      addressLine1: string
      addressLine2?: string | null
      city: string
      stateRegion?: string | null
      postalCode?: string | null
      countryId: number
      isDefault: boolean
    }) => {
      if (payload.id) {
        return await updateSupplierAddressServerFn({
          data: {
            id: payload.id,
            type: payload.type,
            addressLine1: payload.addressLine1,
            addressLine2: payload.addressLine2,
            city: payload.city,
            stateRegion: payload.stateRegion,
            postalCode: payload.postalCode,
            countryId: payload.countryId,
            isDefault: payload.isDefault,
          },
        })
      }
      return await createSupplierAddressServerFn({
        data: {
          ...payload,
          supplierId,
        },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-addresses', supplierId] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] })
      toast.success(t('addresses.savedToast'))
      setIsDialogOpen(false)
      setSelectedAddress(null)
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('addresses.saveFailedError'),
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSupplierAddressServerFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-addresses', supplierId] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] })
      toast.success(t('addresses.deletedToast'))
      setDeleteTarget(null)
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('addresses.saveFailedError'),
      )
    },
  })

  const makeDefaultMutation = useMutation({
    mutationFn: (address: SupplierAddressDTO) =>
      updateSupplierAddressServerFn({
        data: {
          id: address.id,
          type: address.type,
          isDefault: true,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-addresses', supplierId] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] })
      toast.success(t('addresses.defaultUpdatedToast'))
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('addresses.saveFailedError'),
      )
    },
  })

  const getCategoryIcon = (type: AddressType) => {
    switch (type) {
      case 'HEAD_OFFICE':
        return <Building2 className="h-4 w-4 text-primary" />
      case 'BILLING':
        return <Receipt className="h-4 w-4 text-emerald-600" />
      case 'DELIVERY':
        return <Truck className="h-4 w-4 text-blue-600" />
      case 'RETURN':
        return <RotateCcw className="h-4 w-4 text-amber-600" />
      default:
        return <MapPin className="h-4 w-4 text-muted-foreground" />
    }
  }

  const getCategoryLabel = (type: AddressType) =>
    t(`enums.addressType.${type}`, { defaultValue: type })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            {t('addresses.title')}
          </h3>
          <p className="text-xs text-muted-foreground">{t('addresses.subtitle')}</p>
        </div>
        {canManage && (
          <Button
            size="sm"
            onClick={() => {
              setSelectedAddress(null)
              setIsDialogOpen(true)
            }}
          >
            <Plus className="h-4 w-4 me-1.5" />
            {t('addresses.addAddress')}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          {t('addresses.loading')}
        </div>
      ) : addresses.length === 0 ? (
        <div className="p-10 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
          {t('addresses.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((a) => (
            <Card key={a.id} className="shadow-xs border transition-shadow hover:shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {getCategoryIcon(a.type)}
                    <CardTitle className="text-xs font-semibold">
                      {getCategoryLabel(a.type)}
                    </CardTitle>
                    {a.isDefault && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        {t('common.default')}
                      </span>
                    )}
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1">
                      {!a.isDefault && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs px-2 text-muted-foreground hover:text-emerald-700"
                          onClick={() => makeDefaultMutation.mutate(a)}
                          disabled={makeDefaultMutation.isPending}
                          title={t('addresses.setDefaultTitle')}
                        >
                          {t('addresses.setDefault')}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0"
                        onClick={() => {
                          setSelectedAddress(a)
                          setIsDialogOpen(true)
                        }}
                        title={t('addresses.editAddress')}
                      >
                        <Edit2 className="h-3 w-3 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                        onClick={() => setDeleteTarget(a)}
                        disabled={deleteMutation.isPending}
                        title={t('addresses.deleteAddress')}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="text-xs text-foreground space-y-1">
                <div className="font-medium">{a.addressLine1}</div>
                {a.addressLine2 && <div className="text-muted-foreground">{a.addressLine2}</div>}
                <div className="text-muted-foreground">
                  {a.city}
                  {a.stateRegion ? `, ${a.stateRegion}` : ''}
                  {a.postalCode ? ` ${a.postalCode}` : ''}
                </div>
                {a.countryName && (
                  <div className="text-[11px] font-medium text-foreground pt-1">
                    {a.countryName}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isDialogOpen && (
        <AddressDialog
          isOpen={isDialogOpen}
          onClose={() => {
            setIsDialogOpen(false)
            setSelectedAddress(null)
          }}
          onSave={async (payload) => {
            await saveMutation.mutateAsync(payload)
          }}
          address={selectedAddress}
          isLoading={saveMutation.isPending}
        />
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleteMutation.isPending && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('addresses.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? t('addresses.deleteDesc', { type: getCategoryLabel(deleteTarget.type) })
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? t('common.processing') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

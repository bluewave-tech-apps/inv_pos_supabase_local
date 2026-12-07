import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Link2, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  listExternalMappingsServerFn,
  upsertExternalMappingServerFn,
  deleteExternalMappingServerFn,
} from '../../api/sales-channels-integrations.api'

interface ExternalMappingsQueueProps {
  channelId: string
}

export function ExternalMappingsQueue({ channelId }: ExternalMappingsQueueProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const locale = i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-US'
  const queryClient = useQueryClient()
  const [filterType, setFilterType] = useState<string>('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)

  const [entityType, setEntityType] = useState<'PRODUCT' | 'VARIANT' | 'ORDER'>('VARIANT')
  const [internalEntityId, setInternalEntityId] = useState('')
  const [externalEntityId, setExternalEntityId] = useState('')
  const [externalReference, setExternalReference] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['sales-channels', 'mappings', channelId, filterType],
    queryFn: () =>
      listExternalMappingsServerFn({
        data: {
          channelId,
          entityType: filterType === 'ALL' ? undefined : (filterType as any),
        },
      }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'mappings', channelId] })
  }

  const upsertMutation = useMutation({
    mutationFn: async () => {
      return upsertExternalMappingServerFn({
        data: {
          channelId,
          entityType,
          internalEntityId,
          externalEntityId,
          externalReference: externalReference || null,
        },
      })
    },
    onSuccess: () => {
      invalidate()
      setIsModalOpen(false)
      setInternalEntityId('')
      setExternalEntityId('')
      setExternalReference('')
      setErrorMessage(null)
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || t('integrations.mappings.errors.saveFailed'))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (mappingId: string) =>
      deleteExternalMappingServerFn({ data: { channelId, mappingId } }),
    onSuccess: () => invalidate(),
  })

  const mappings = query.data ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base flex items-center gap-2">
            <Link2 className="h-5 w-5 text-indigo-500" />
            {t('integrations.mappings.title')}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('integrations.mappings.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-[140px] h-8 text-xs">
              <SelectValue placeholder={t('integrations.mappings.filters.allEntities')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('integrations.mappings.filters.allEntities')}</SelectItem>
              <SelectItem value="VARIANT">{t('integrations.mappings.entityTypes.VARIANT')}</SelectItem>
              <SelectItem value="PRODUCT">{t('integrations.mappings.entityTypes.PRODUCT')}</SelectItem>
              <SelectItem value="ORDER">{t('integrations.mappings.entityTypes.ORDER')}</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="me-1.5 h-4 w-4" />
            {t('actions.addMapping')}
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('integrations.mappings.table.entityType')}</TableHead>
                <TableHead>{t('integrations.mappings.table.internalId')}</TableHead>
                <TableHead>{t('integrations.mappings.table.externalId')}</TableHead>
                <TableHead>{t('integrations.mappings.table.externalReference')}</TableHead>
                <TableHead>{t('integrations.mappings.table.lastSynced')}</TableHead>
                <TableHead className="text-end">{t('integrations.mappings.table.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mappings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    {t('integrations.mappings.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                mappings.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <Badge variant="outline" className="text-xs font-mono">
                        {t(`integrations.mappings.entityTypes.${m.entityType}`, {
                          defaultValue: m.entityType,
                        })}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">#{m.internalEntityId}</TableCell>
                    <TableCell className="font-semibold text-xs">{m.externalEntityId}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {m.externalReference ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {m.lastSyncedAt
                        ? new Date(m.lastSyncedAt).toLocaleString(locale)
                        : t('integrations.common.never')}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => deleteMutation.mutate(m.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('integrations.mappings.modal.title')}</DialogTitle>
            <DialogDescription>
              {t('integrations.mappings.modal.description')}
            </DialogDescription>
          </DialogHeader>

          {errorMessage && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {errorMessage}
            </div>
          )}

          <div className="space-y-4 py-2">
            <div>
              <Label>{t('integrations.mappings.modal.entityTypeLabel')}</Label>
              <Select value={entityType} onValueChange={(v: any) => setEntityType(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VARIANT">
                    {t('integrations.mappings.modal.entityTypeOptions.VARIANT')}
                  </SelectItem>
                  <SelectItem value="PRODUCT">
                    {t('integrations.mappings.modal.entityTypeOptions.PRODUCT')}
                  </SelectItem>
                  <SelectItem value="ORDER">
                    {t('integrations.mappings.modal.entityTypeOptions.ORDER')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>{t('integrations.mappings.modal.internalIdLabel')}</Label>
              <Input
                value={internalEntityId}
                onChange={(e) => setInternalEntityId(e.target.value)}
                placeholder={t('integrations.mappings.modal.internalIdPlaceholder')}
              />
            </div>

            <div>
              <Label>{t('integrations.mappings.modal.externalIdLabel')}</Label>
              <Input
                value={externalEntityId}
                onChange={(e) => setExternalEntityId(e.target.value)}
                placeholder={t('integrations.mappings.modal.externalIdPlaceholder')}
              />
            </div>

            <div>
              <Label>{t('integrations.mappings.modal.externalReferenceLabel')}</Label>
              <Input
                value={externalReference}
                onChange={(e) => setExternalReference(e.target.value)}
                placeholder={t('integrations.mappings.modal.externalReferencePlaceholder')}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              {t('integrations.common.cancel')}
            </Button>
            <Button onClick={() => upsertMutation.mutate()} disabled={upsertMutation.isPending}>
              {upsertMutation.isPending
                ? t('integrations.mappings.modal.saving')
                : t('integrations.mappings.modal.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}


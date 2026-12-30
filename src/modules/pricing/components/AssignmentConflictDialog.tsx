/**
 * Assignment Conflict Warning Dialog Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/AssignmentConflictDialog
 */

import React from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ShieldAlert, ArrowRight } from 'lucide-react'
import { formatLocaleDate } from '@/lib/i18n/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { PriceListAssignmentDTO } from '../types/pricing.types'

interface AssignmentConflictDialogProps {
  isOpen: boolean
  onClose: () => void
  conflictingAssignments: Array<Partial<PriceListAssignmentDTO> & {
    priceListCode?: string
    priceListName?: string
  }>
  message?: string
}

export function AssignmentConflictDialog({
  isOpen,
  onClose,
  conflictingAssignments,
  message,
}: AssignmentConflictDialogProps) {
  const { t, i18n } = useTranslation('pricing')

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="h-5 w-5" />
            {t('conflictDialog.title')}
          </DialogTitle>
          <DialogDescription>
            {message || t('conflictDialog.defaultMessage')}
          </DialogDescription>
        </DialogHeader>

        <div className="py-3 space-y-3">
          <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md text-destructive text-xs">
            <p className="font-semibold mb-1">{t('conflictDialog.invariantTitle')}</p>
            <p>
              {t('conflictDialog.invariantBody')}
            </p>
          </div>

          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">{t('conflictDialog.colPriceList')}</TableHead>
                  <TableHead className="text-xs">{t('conflictDialog.colScope')}</TableHead>
                  <TableHead className="text-xs">{t('conflictDialog.colTarget')}</TableHead>
                  <TableHead className="text-xs">{t('conflictDialog.colPriority')}</TableHead>
                  <TableHead className="text-xs">{t('conflictDialog.colValidWindow')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {conflictingAssignments.map((a, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="font-medium text-xs">
                      {a.priceListName || a.priceListCode || t('assignmentsUi.listFallback', { id: a.priceListId })}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {a.scopeType ? t(`scopes.${a.scopeType}`, { defaultValue: a.scopeType }) : '—'}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {a.targetId || t('conflictDialog.companyFallback')}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-xs text-primary">
                      {a.priority}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {a.validFrom ? formatLocaleDate(a.validFrom, i18n.language) : t('conflictDialog.immediate')}
                      {' '}
                      <span className="inline-block rtl:rotate-180">→</span>
                      {' '}
                      {a.validTo ? formatLocaleDate(a.validTo, i18n.language) : t('conflictDialog.openEnd')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter>
          <Button variant="default" onClick={onClose}>
            {t('conflictDialog.acknowledgeBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

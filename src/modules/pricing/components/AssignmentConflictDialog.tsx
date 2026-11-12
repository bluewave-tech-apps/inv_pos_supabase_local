/**
 * Assignment Conflict Warning Dialog Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/AssignmentConflictDialog
 */

import React from 'react'
import { AlertTriangle, ShieldAlert, ArrowRight } from 'lucide-react'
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
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="h-5 w-5" />
            Pricing Scope Assignment Conflict Detected
          </DialogTitle>
          <DialogDescription>
            {message ||
              'Two or more active assignments share the exact same Specificity Rank and Priority for the target scope. The centralized engine strictly forbids non-deterministic ties.'}
          </DialogDescription>
        </DialogHeader>

        <div className="py-3 space-y-3">
          <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md text-destructive text-xs">
            <p className="font-semibold mb-1">Architecture Invariant (SC-008)</p>
            <p>
              Under zero-ambiguity pricing rules, when two price lists target the same commercial scope
              with identical priority and overlapping validity windows, resolution aborts with a CONFLICT error.
              Please adjust one assignment to have a higher priority integer or non-overlapping validity dates.
            </p>
          </div>

          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Price List</TableHead>
                  <TableHead className="text-xs">Scope</TableHead>
                  <TableHead className="text-xs">Target</TableHead>
                  <TableHead className="text-xs">Priority</TableHead>
                  <TableHead className="text-xs">Valid Window</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {conflictingAssignments.map((a, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="font-medium text-xs">
                      {a.priceListName || a.priceListCode || `List #${a.priceListId}`}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {a.scopeType}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {a.targetId || 'COMPANY'}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-xs text-primary">
                      {a.priority}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {a.validFrom ? new Date(a.validFrom).toLocaleDateString() : 'Immediate'}
                      {' → '}
                      {a.validTo ? new Date(a.validTo).toLocaleDateString() : 'Open'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter>
          <Button variant="default" onClick={onClose}>
            Acknowledge & Adjust
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

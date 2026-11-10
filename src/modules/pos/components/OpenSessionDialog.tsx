/**
 * Open POS Drawer Session Dialog
 * Feature: 010-transactions-management (US3: T032)
 */

import React, { useState } from 'react';
import { Banknote, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

interface OpenSessionDialogProps {
  isOpen: boolean;
  terminals: Array<{ id: string; code: string; name: string }>;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmOpen: (payload: {
    posTerminalId: string;
    openingFloat: string;
    notes?: string;
  }) => Promise<void>;
}

export function OpenSessionDialog({
  isOpen,
  terminals,
  isSubmitting,
  onClose,
  onConfirmOpen,
}: OpenSessionDialogProps) {
  const [terminalId, setTerminalId] = useState(terminals[0]?.id || '');
  const [openingFloat, setOpeningFloat] = useState('100.00');
  const [notes, setNotes] = useState('');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="border-b">
          <CardTitle className="text-base flex items-center gap-2">
            <Banknote className="w-5 h-5 text-primary" />
            Open Cash Drawer Session
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">POS Terminal *</label>
            <select
              value={terminalId}
              onChange={(e) => setTerminalId(e.target.value)}
              className="w-full h-9 rounded-md border bg-background px-3 text-xs"
            >
              <option value="">Select Terminal</option>
              {terminals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Opening Float ($) *</label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
              className="h-9 text-xs font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Notes</label>
            <Input
              placeholder="Shift notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              disabled={isSubmitting || !terminalId}
              onClick={() =>
                onConfirmOpen({
                  posTerminalId: terminalId,
                  openingFloat,
                  notes: notes || undefined,
                })
              }
            >
              <Play className="w-4 h-4 mr-1.5" />
              {isSubmitting ? 'Opening...' : 'Open Session'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


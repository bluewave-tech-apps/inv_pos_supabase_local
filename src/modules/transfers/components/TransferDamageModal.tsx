/**
 * Damaged Goods Segregation & Quarantine Routing Modal
 * Feature: 011-inventory-transfers (US8: T059)
 */

import React, { useState } from 'react';
import { ShieldAlert, Camera, Plus, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';

export interface TransferDamageModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inventoryCode: string;
  productName?: string;
  quantityDamaged: string;
  initialReason: string;
  initialPhotoUrls: string[];
  requirePhotoOnDamage?: boolean;
  onSaveDamageDetails: (details: {
    damageReason: string;
    damagePhotoUrls: string[];
  }) => void;
}

export const TransferDamageModal: React.FC<TransferDamageModalProps> = ({
  open,
  onOpenChange,
  inventoryCode,
  productName,
  quantityDamaged,
  initialReason,
  initialPhotoUrls,
  requirePhotoOnDamage = true,
  onSaveDamageDetails,
}) => {
  const [reason, setReason] = useState(initialReason);
  const [photoUrls, setPhotoUrls] = useState<string[]>(initialPhotoUrls);
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAddPhoto = () => {
    const trimmed = newPhotoUrl.trim();
    if (!trimmed) return;
    setPhotoUrls((prev) => [...prev, trimmed]);
    setNewPhotoUrl('');
  };

  const handleRemovePhoto = (index: number) => {
    setPhotoUrls((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = () => {
    if (!reason.trim()) {
      setError('Damage reason is required when segregating damaged stock into quarantine.');
      return;
    }
    if (requirePhotoOnDamage && photoUrls.length === 0) {
      setError('At least one damage photo URL is required by company policy.');
      return;
    }
    setError(null);
    onSaveDamageDetails({
      damageReason: reason.trim(),
      damagePhotoUrls: photoUrls,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-600">
            <ShieldAlert className="h-5 w-5" />
            <DialogTitle>Quarantine & Damage Inspection Evidence</DialogTitle>
          </div>
          <DialogDescription>
            Damaged units for <span className="font-mono font-semibold">{inventoryCode}</span> (
            {Number(quantityDamaged).toFixed(4)} units) will be routed to the destination
            warehouse&apos;s <span className="font-mono font-semibold">QUARANTINE</span> location
            with <span className="font-mono">DAMAGED</span> status.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {productName && (
            <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3 text-xs text-amber-900 border border-amber-200">
              <span>{productName}</span>
              <Badge className="bg-amber-200 text-amber-900">
                Quarantine Qty: {Number(quantityDamaged).toFixed(4)}
              </Badge>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Damage Root Cause / Inspection Notes *
            </label>
            <Textarea
              rows={3}
              placeholder="e.g., Water damage on outer carton during transit, crushed seal..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Camera className="h-3.5 w-3.5 text-muted-foreground" />
              Photographic Evidence URLs {requirePhotoOnDamage ? '*' : '(Optional)'}
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="https://storage.company.local/damage-photos/img-01.jpg"
                value={newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
              />
              <Button type="button" variant="outline" size="sm" onClick={handleAddPhoto}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {photoUrls.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {photoUrls.map((url, idx) => (
                  <li
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-700"
                  >
                    <span className="truncate max-w-xs">{url}</span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} className="bg-amber-600 hover:bg-amber-700 text-white">
            Confirm Quarantine Segregation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};


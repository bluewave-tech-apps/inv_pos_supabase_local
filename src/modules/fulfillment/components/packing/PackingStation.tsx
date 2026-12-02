/**
 * Multi-Package Packing Station Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/packing/PackingStation
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PackageBarcodeLabel } from './PackageBarcodeLabel';
import { PackageCheck, Box, Plus, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { getPackableQuantity, getRemainingPackableQuantity } from '../../utils/fulfillment-math';
import type { FulfillmentDTO, PackageDTO, PackageType } from '../../types/fulfillment.types';

interface PackingStationProps {
  fulfillment: FulfillmentDTO;
  packages: PackageDTO[];
  isSubmitting?: boolean;
  onCreatePackage: (params: {
    packageType: PackageType;
    grossWeightKg?: number;
    netWeightKg?: number;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    items: Array<{ fulfillmentLineId: string; packedQuantity: number }>;
  }) => Promise<void>;
  onCompletePacking: () => Promise<void>;
}

export const PackingStation: React.FC<PackingStationProps> = ({
  fulfillment,
  packages,
  isSubmitting = false,
  onCreatePackage,
  onCompletePacking,
}) => {
  const [packageType, setPackageType] = useState<PackageType>('BOX');
  const [grossWeight, setGrossWeight] = useState<string>('1.5');
  const [length, setLength] = useState<string>('30');
  const [width, setWidth] = useState<string>('20');
  const [height, setHeight] = useState<string>('15');

  const linesSignature = useMemo(
    () =>
      fulfillment.lines
        .map(
          (l) =>
            `${l.id}:${l.acceptedQuantity}:${l.pickedQuantity}:${l.packedQuantity}`
        )
        .join('|'),
    [fulfillment.lines]
  );

  // Track allocation of line items for the new package
  const [packQuantities, setPackQuantities] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    fulfillment.lines.forEach((l) => {
      initial[l.id] = getRemainingPackableQuantity(l).toNumber();
    });
    return initial;
  });

  useEffect(() => {
    const next: Record<string, number> = {};
    fulfillment.lines.forEach((l) => {
      next[l.id] = getRemainingPackableQuantity(l).toNumber();
    });
    setPackQuantities(next);
  }, [fulfillment.id, linesSignature]);

  const totalPackable = fulfillment.lines.reduce(
    (sum, l) => sum + getPackableQuantity(l).toNumber(),
    0
  );
  const totalPacked = fulfillment.lines.reduce(
    (sum, l) => sum + Number(l.packedQuantity || 0),
    0
  );
  const totalRemaining = fulfillment.lines.reduce(
    (sum, l) => sum + getRemainingPackableQuantity(l).toNumber(),
    0
  );
  const allPacked = totalPackable > 0 && totalPacked >= totalPackable;

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const itemsToPack = fulfillment.lines
      .filter((l) => (packQuantities[l.id] || 0) > 0)
      .map((l) => ({
        fulfillmentLineId: l.id,
        packedQuantity: packQuantities[l.id],
      }));

    if (itemsToPack.length === 0) {
      toast.error('Please specify at least one item quantity to pack.');
      return;
    }

    await onCreatePackage({
      packageType,
      grossWeightKg: grossWeight ? Number(grossWeight) : undefined,
      lengthCm: length ? Number(length) : undefined,
      widthCm: width ? Number(width) : undefined,
      heightCm: height ? Number(height) : undefined,
      items: itemsToPack,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Overview Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-primary" />
                Packing Station: #{fulfillment.fulfillmentNumber}
              </CardTitle>
              <CardDescription>
                Pack picked / quality-accepted items into barcoded shipping containers and record physical weights & dimensions
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Packing Progress</div>
                <div className="text-sm font-bold">
                  {totalPacked} / {totalPackable} units
                </div>
              </div>
              <Button
                disabled={isSubmitting || !allPacked}
                onClick={onCompletePacking}
                className="gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                Complete Packing
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Line Items Remaining to Pack & Package Creator Form */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Box className="h-4 w-4 text-primary" />
                New Package Configuration
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddPackage} className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <Label htmlFor="pkg-type" className="text-xs">Container Type</Label>
                    <Select value={packageType} onValueChange={(v: any) => setPackageType(v)}>
                      <SelectTrigger id="pkg-type" className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BOX">Box</SelectItem>
                        <SelectItem value="PALLET">Pallet</SelectItem>
                        <SelectItem value="ENVELOPE">Envelope</SelectItem>
                        <SelectItem value="CRATE">Crate</SelectItem>
                        <SelectItem value="CUSTOM">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="pkg-weight" className="text-xs">Gross Wt (kg)</Label>
                    <Input
                      id="pkg-weight"
                      type="number"
                      step="0.01"
                      className="h-8 text-xs font-mono"
                      value={grossWeight}
                      onChange={(e) => setGrossWeight(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="pkg-length" className="text-xs">L (cm)</Label>
                    <Input
                      id="pkg-length"
                      type="number"
                      className="h-8 text-xs font-mono"
                      value={length}
                      onChange={(e) => setLength(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="pkg-width" className="text-xs">W × H (cm)</Label>
                    <div className="flex gap-1">
                      <Input
                        type="number"
                        className="h-8 text-xs font-mono"
                        placeholder="W"
                        value={width}
                        onChange={(e) => setWidth(e.target.value)}
                      />
                      <Input
                        type="number"
                        className="h-8 text-xs font-mono"
                        placeholder="H"
                        value={height}
                        onChange={(e) => setHeight(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-semibold mb-1.5 block">Select Items for this Package</Label>
                  <div className="rounded border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="h-8">
                          <TableHead className="text-xs">Product</TableHead>
                          <TableHead className="text-xs text-right">Packable</TableHead>
                          <TableHead className="text-xs text-right">Already Packed</TableHead>
                          <TableHead className="text-xs text-right">Qty in this Pkg</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {fulfillment.lines.map((l) => {
                          const packable = getPackableQuantity(l).toNumber();
                          const remaining = getRemainingPackableQuantity(l).toNumber();
                          const sourceLabel = Number(l.acceptedQuantity) > 0 ? 'QC' : 'Picked';

                          return (
                            <TableRow key={l.id} className="h-9">
                              <TableCell className="text-xs font-medium">
                                {l.productName || l.sku || `Item #${l.inventoryItemId}`}
                              </TableCell>
                              <TableCell className="text-xs text-right">
                                <span className="font-mono">{packable}</span>
                                <span className="ml-1 text-[10px] text-muted-foreground">({sourceLabel})</span>
                              </TableCell>
                              <TableCell className="text-xs text-right text-muted-foreground font-mono">
                                {l.packedQuantity}
                              </TableCell>
                              <TableCell className="text-xs text-right">
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={remaining}
                                  className="w-20 text-right h-7 ml-auto text-xs font-mono"
                                  value={packQuantities[l.id] ?? 0}
                                  onChange={(e) => {
                                    const parsed = Number(e.target.value);
                                    const clamped = Number.isNaN(parsed)
                                      ? 0
                                      : Math.min(remaining, Math.max(0, parsed));
                                    setPackQuantities((prev) => ({
                                      ...prev,
                                      [l.id]: clamped,
                                    }));
                                  }}
                                  disabled={remaining <= 0}
                                />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSubmitting || totalRemaining <= 0}
                    className="gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Package & Barcode
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: List of Created Packages & Barcode Labels */}
        <div className="space-y-4">
          <h3 className="font-semibold text-sm flex items-center gap-1.5">
            <Box className="h-4 w-4 text-primary" />
            Created Packages ({packages.length})
          </h3>

          {packages.length === 0 ? (
            <div className="p-8 border rounded-lg text-center text-xs text-muted-foreground bg-muted/20">
              No packages created yet. Use the form to pack items into containers.
            </div>
          ) : (
            <div className="space-y-3">
              {packages.map((pkg) => (
                <PackageBarcodeLabel
                  key={pkg.id}
                  pkg={pkg}
                  fulfillmentNumber={fulfillment.fulfillmentNumber}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

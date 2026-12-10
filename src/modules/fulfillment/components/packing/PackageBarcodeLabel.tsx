/**
 * Shipping Package Barcode Label Component
 * Printable thermal or standard label format
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/packing/PackageBarcodeLabel
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Barcode, Printer, Box, Scale } from 'lucide-react';
import type { PackageDTO } from '../../types/fulfillment.types';

interface PackageBarcodeLabelProps {
  pkg: PackageDTO;
  fulfillmentNumber?: string;
  destinationCity?: string;
  onPrint?: () => void;
}

export const PackageBarcodeLabel: React.FC<PackageBarcodeLabelProps> = ({
  pkg,
  fulfillmentNumber,
  destinationCity,
  onPrint,
}) => {
  const { t } = useTranslation('fulfillment');
  const handlePrint = () => {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  };

  return (
    <Card
      dir="ltr"
      className="w-full max-w-sm border-2 border-dashed border-primary/40 bg-card p-4 space-y-3 font-mono print:border-black print:shadow-none"
    >
      <div className="flex justify-between items-start border-b pb-2">
        <div>
          <div className="text-xs text-muted-foreground uppercase font-sans">Package Manifest</div>
          <div className="text-lg font-bold tracking-tight">{pkg.packageNumber}</div>
        </div>
        <Badge variant="outline" className="font-sans">
          {pkg.packageType}
        </Badge>
      </div>

      <div className="space-y-1 text-xs">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Fulfillment:</span>
          <span className="font-bold">{fulfillmentNumber || 'N/A'}</span>
        </div>
        {destinationCity && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Destination:</span>
            <span className="font-bold">{destinationCity}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-muted-foreground">Gross Weight:</span>
          <span>{pkg.grossWeightKg ? `${pkg.grossWeightKg} kg` : 'N/A'}</span>
        </div>
        {(pkg.lengthCm || pkg.widthCm || pkg.heightCm) && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Dimensions:</span>
            <span>{`${pkg.lengthCm || 0}×${pkg.widthCm || 0}×${pkg.heightCm || 0} cm`}</span>
          </div>
        )}
      </div>

      {/* Simulated High-Density Barcode Graphic */}
      <div className="flex flex-col items-center justify-center p-3 bg-muted/40 rounded border space-y-1">
        <div className="h-12 w-full flex items-center justify-center gap-0.5 px-4 overflow-hidden">
          {/* Visual barcode representation */}
          {Array.from({ length: 48 }).map((_, i) => (
            <div
              key={i}
              className="bg-foreground h-full"
              style={{
                width: (i % 3 === 0 ? '3px' : i % 2 === 0 ? '2px' : '1px'),
                opacity: (i * 7) % 5 === 0 ? 0.3 : 1,
              }}
            />
          ))}
        </div>
        <div className="text-xs tracking-widest font-bold text-center">{pkg.packageBarcode}</div>
      </div>

      <div className="pt-1 print:hidden flex justify-end">
        <Button size="sm" variant="outline" className="gap-1.5 w-full" onClick={handlePrint}>
          <Printer className="h-3.5 w-3.5" /> {t('components.barcodeLabel.printLabel')}
        </Button>
      </div>
    </Card>
  );
};

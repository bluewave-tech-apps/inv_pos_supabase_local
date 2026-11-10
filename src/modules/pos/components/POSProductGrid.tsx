/**
 * POS Product Grid & Barcode Search Component
 * Feature: 010-transactions-management (US1: T018)
 */

import React, { useState } from 'react';
import { Search, Barcode, Package, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { usePOSCartStore } from '../stores/pos-cart.store';

export interface POSLookupItem {
  inventoryItemId: string;
  inventoryCode: string;
  sku: string;
  barcode: string | null;
  name: string;
  variantName: string;
  unitOfMeasureId: string;
  unitSymbol: string;
  unitPrice: string;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
}

interface POSProductGridProps {
  products: POSLookupItem[];
  isLoading: boolean;
  onSearchChange: (query: string) => void;
}

export function POSProductGrid({
  products,
  isLoading,
  onSearchChange,
}: POSProductGridProps) {
  const [searchInput, setSearchInput] = useState('');
  const addItem = usePOSCartStore((s) => s.addItem);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchInput(val);
    onSearchChange(val);
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && products.length === 1) {
      const p = products[0];
      if (Number(p.quantityAvailable) > 0) {
        addItem({
          inventoryItemId: p.inventoryItemId,
          sku: p.sku,
          name: p.name,
          unitOfMeasureId: p.unitOfMeasureId,
          unitSymbol: p.unitSymbol,
          unitPrice: p.unitPrice,
          availableStock: p.quantityAvailable,
        });
        setSearchInput('');
        onSearchChange('');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={handleSearch}
            onKeyDown={handleBarcodeEnter}
            placeholder="Scan barcode or search by SKU, code, or product name..."
            className="pl-9 pr-10"
          />
          <Barcode className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Card key={idx} className="animate-pulse h-36 bg-muted/30" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm">No matching products found in assigned warehouse.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {products.map((product) => {
            const avail = Number(product.quantityAvailable);
            const isOutOfStock = avail <= 0;

            return (
              <Card
                key={product.inventoryItemId}
                className={`transition-all hover:shadow-md ${
                  isOutOfStock ? 'opacity-60' : 'cursor-pointer hover:border-primary'
                }`}
                onClick={() => {
                  if (!isOutOfStock) {
                    addItem({
                      inventoryItemId: product.inventoryItemId,
                      sku: product.sku,
                      name: product.name,
                      unitOfMeasureId: product.unitOfMeasureId,
                      unitSymbol: product.unitSymbol,
                      unitPrice: product.unitPrice,
                      availableStock: product.quantityAvailable,
                    });
                  }
                }}
              >
                <CardContent className="p-3 flex flex-col justify-between h-full space-y-2">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-xs font-mono text-muted-foreground truncate">
                        {product.sku}
                      </span>
                      <Badge
                        variant={isOutOfStock ? 'destructive' : 'outline'}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {avail.toFixed(0)} {product.unitSymbol}
                      </Badge>
                    </div>
                    <h4 className="font-medium text-sm line-clamp-2 text-foreground">
                      {product.name}
                    </h4>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t">
                    <span className="font-bold text-primary text-sm">
                      ${Number(product.unitPrice).toFixed(2)}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isOutOfStock}
                      className="h-7 px-2"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      Add
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}


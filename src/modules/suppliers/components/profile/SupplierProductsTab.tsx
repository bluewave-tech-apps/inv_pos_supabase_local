/**
 * Supplier Products & Purchasing UOM Master Tab
 * Feature: 009-supplier-management (US4: T043)
 * @module modules/suppliers/components/profile/SupplierProductsTab
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Boxes, Search } from 'lucide-react';
import { listSupplierProductsServerFn } from '../../api/supplier-products.api';
import { SupplierProductsTable } from './SupplierProductsTable';
import { LinkProductDialog } from './LinkProductDialog';
import type { SupplierDetailDTO } from '../../types/supplier.types';

interface SupplierProductsTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierProductsTab: React.FC<SupplierProductsTabProps> = ({ supplier }) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['supplier-products', supplier.id],
    queryFn: async () => {
      return await listSupplierProductsServerFn({ data: supplier.id });
    },
  });

  const filteredProducts = products.filter((p) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      p.productName.toLowerCase().includes(term) ||
      p.productSku.toLowerCase().includes(term) ||
      (p.supplierSku && p.supplierSku.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-6">
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <Boxes className="h-4 w-4 text-primary" />
              <span>Catalog Items & Logistics Mappings</span>
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Approved products, purchasing units of measure (UOM), minimum order quantities, and preferred vendor status.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-48">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter items..."
                className="pl-8 h-8 text-xs"
              />
            </div>
            <Button
              size="sm"
              onClick={() => setIsDialogOpen(true)}
              className="h-8 text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Link Product
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              Loading linked catalog items...
            </div>
          ) : (
            <SupplierProductsTable
              supplierId={supplier.id}
              products={filteredProducts}
            />
          )}
        </CardContent>
      </Card>

      {/* Link Product Dialog */}
      <LinkProductDialog
        supplierId={supplier.id}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />
    </div>
  );
};


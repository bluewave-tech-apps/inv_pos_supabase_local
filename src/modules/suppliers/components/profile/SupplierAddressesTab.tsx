/**
 * Supplier Addresses Tab Component
 * Feature: 009-supplier-management (US2: T029)
 * @module modules/suppliers/components/profile/SupplierAddressesTab
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Plus, Edit2, Trash2, CheckCircle2, MapPin, Building2, Truck, RotateCcw, Receipt } from 'lucide-react';
import {
  listSupplierAddressesServerFn,
  createSupplierAddressServerFn,
  updateSupplierAddressServerFn,
  deleteSupplierAddressServerFn,
} from '../../api/supplier-addresses.api';
import { AddressDialog } from './AddressDialog';
import type { SupplierAddressDTO, AddressType } from '../../types/supplier.types';

interface SupplierAddressesTabProps {
  supplierId: string;
}

export const SupplierAddressesTab: React.FC<SupplierAddressesTabProps> = ({ supplierId }) => {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState<SupplierAddressDTO | null>(null);

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['supplier-addresses', supplierId],
    queryFn: () => listSupplierAddressesServerFn({ data: supplierId }),
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (payload.id) {
        return await updateSupplierAddressServerFn({ data: payload });
      }
      return await createSupplierAddressServerFn({
        data: {
          ...payload,
          supplierId,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-addresses', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      setIsDialogOpen(false);
      setSelectedAddress(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSupplierAddressServerFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-addresses', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
    },
  });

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
      queryClient.invalidateQueries({ queryKey: ['supplier-addresses', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
    },
  });

  const getCategoryIcon = (type: AddressType) => {
    switch (type) {
      case 'HEAD_OFFICE':
        return <Building2 className="h-4 w-4 text-primary" />;
      case 'BILLING':
        return <Receipt className="h-4 w-4 text-emerald-600" />;
      case 'DELIVERY':
        return <Truck className="h-4 w-4 text-blue-600" />;
      case 'RETURN':
        return <RotateCcw className="h-4 w-4 text-amber-600" />;
      default:
        return <MapPin className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getCategoryLabel = (type: AddressType) => {
    switch (type) {
      case 'HEAD_OFFICE':
        return 'Head Office';
      case 'BILLING':
        return 'Billing & Accounts';
      case 'DELIVERY':
        return 'Delivery / Warehouse';
      case 'RETURN':
        return 'Returns & RMA';
      default:
        return type;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" />
            Categorized Business Locations & Addresses
          </h3>
          <p className="text-xs text-muted-foreground">
            Manage physical headquarters, dispatch warehouses, billing accounts, and returns receiving docks.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setSelectedAddress(null);
            setIsDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Add Address
        </Button>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-muted-foreground">Loading addresses...</div>
      ) : addresses.length === 0 ? (
        <div className="p-10 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
          No business addresses registered for this supplier yet. Click &quot;Add Address&quot; to define a location.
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
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        Default
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {!a.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs px-2 text-muted-foreground hover:text-emerald-700"
                        onClick={() => makeDefaultMutation.mutate(a)}
                        disabled={makeDefaultMutation.isPending}
                        title="Set as Default for this type"
                      >
                        Set Default
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0"
                      onClick={() => {
                        setSelectedAddress(a);
                        setIsDialogOpen(true);
                      }}
                      title="Edit Address"
                    >
                      <Edit2 className="h-3 w-3 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                      onClick={() => {
                        if (confirm(`Delete this ${a.type} address?`)) {
                          deleteMutation.mutate(a.id);
                        }
                      }}
                      disabled={deleteMutation.isPending}
                      title="Delete Address"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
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
            setIsDialogOpen(false);
            setSelectedAddress(null);
          }}
          onSave={async (payload) => {
            await saveMutation.mutateAsync(payload);
          }}
          address={selectedAddress}
          isLoading={saveMutation.isPending}
        />
      )}
    </div>
  );
};


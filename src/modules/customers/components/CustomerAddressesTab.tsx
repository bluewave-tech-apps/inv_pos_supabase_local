import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Pencil, Archive, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  addCustomerAddressFn,
  archiveCustomerAddressFn,
  listCustomerAddressesFn,
  setDefaultCustomerAddressFn,
  updateCustomerAddressFn,
} from '../api/customer-addresses-contacts.api';
import type { CustomerAddressDto } from '../types/customer.types';
import { AddressFormDialog } from './AddressFormDialog';

export function CustomerAddressesTab({ customerId }: { customerId: string }) {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerAddressDto | null>(null);

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['customer-addresses', customerId],
    queryFn: () => listCustomerAddressesFn({ data: { customerId } }),
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['customer-addresses', customerId] });

  const addMutation = useMutation({
    mutationFn: (payload: any) => addCustomerAddressFn({ data: { customerId, payload } }),
    onSuccess: refresh,
  });

  const updateMutation = useMutation({
    mutationFn: ({ addressId, payload }: { addressId: string; payload: any }) =>
      updateCustomerAddressFn({ data: { customerId, addressId, payload } }),
    onSuccess: refresh,
  });

  const archiveMutation = useMutation({
    mutationFn: (addressId: string) =>
      archiveCustomerAddressFn({ data: { customerId, addressId } }),
    onSuccess: refresh,
  });

  const defaultMutation = useMutation({
    mutationFn: ({
      addressId,
      defaultType,
    }: {
      addressId: string;
      defaultType: 'BILLING' | 'SHIPPING' | 'BOTH';
    }) =>
      setDefaultCustomerAddressFn({
        data: { customerId, addressId, payload: { defaultType } },
      }),
    onSuccess: refresh,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Saved Addresses</h3>
        <PermissionGate permission="customers.addresses.manage">
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4 me-1" aria-hidden="true" />
            Add Address
          </Button>
        </PermissionGate>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading addresses...</p>
      ) : addresses.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No active addresses recorded for this customer.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <Card key={addr.id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <div className="font-medium text-sm">
                        {addr.label || addr.addressTypeName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {addr.addressTypeCode}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {addr.isDefaultBilling && <Badge>Default Billing</Badge>}
                    {addr.isDefaultShipping && (
                      <Badge variant="secondary">Default Shipping</Badge>
                    )}
                  </div>
                </div>

                <div className="text-xs space-y-0.5 text-muted-foreground">
                  <div>
                    {[addr.street, addr.buildingNumber, addr.district, addr.cityName]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </div>
                  <div>
                    {[addr.regionName, addr.countryName, addr.postalCode]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                  {addr.recipientName && (
                    <div>
                      Recipient: {addr.recipientName}{' '}
                      {addr.recipientPhone ? `(${addr.recipientPhone})` : ''}
                    </div>
                  )}
                  {addr.latitude !== null && addr.longitude !== null && (
                    <div className="font-mono">
                      GPS: {addr.latitude}, {addr.longitude}
                    </div>
                  )}
                </div>

                <PermissionGate permission="customers.addresses.manage">
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t">
                    {!addr.isDefaultBilling && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() =>
                          defaultMutation.mutate({ addressId: addr.id, defaultType: 'BILLING' })
                        }
                      >
                        <Star className="h-3 w-3 me-1" aria-hidden="true" /> Billing
                      </Button>
                    )}
                    {!addr.isDefaultShipping && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() =>
                          defaultMutation.mutate({ addressId: addr.id, defaultType: 'SHIPPING' })
                        }
                      >
                        <Star className="h-3 w-3 me-1" aria-hidden="true" /> Shipping
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs ms-auto"
                      onClick={() => {
                        setEditing(addr);
                        setDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3 w-3 me-1" aria-hidden="true" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive"
                      onClick={() => archiveMutation.mutate(addr.id)}
                    >
                      <Archive className="h-3 w-3 me-1" aria-hidden="true" /> Archive
                    </Button>
                  </div>
                </PermissionGate>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AddressFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialAddress={editing}
        isSubmitting={addMutation.isPending || updateMutation.isPending}
        onSave={async (input) => {
          if (editing) {
            await updateMutation.mutateAsync({ addressId: editing.id, payload: input });
          } else {
            await addMutation.mutateAsync(input);
          }
        }}
      />
    </div>
  );
}
